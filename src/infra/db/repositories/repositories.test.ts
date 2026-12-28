import { beforeEach, describe, expect, it } from "vitest";
import { newId } from "../../../core/domain/id.ts";
import type { NewAppointment, Repositories } from "../../../core/ports/index.ts";
import { type ClinicContext, DomainError } from "../../../core/use-cases/context.ts";
import { createTestApp, type TestApp } from "../../../test-support/test-app.ts";
import * as schema from "../schema.ts";

let app: TestApp;
let repos: Repositories;
let mine: ClinicContext;
let other: ClinicContext;

beforeEach(async () => {
	app = createTestApp();
	repos = app.repos;
	mine = await app.seedClinic("exemplo", "user-1");
	other = await app.seedClinic("outra", "user-2");
});

async function seedPatient(clinicId: string): Promise<string> {
	const id = newId();
	await repos.patients.insert(clinicId, {
		id,
		name: "Paciente Teste",
		searchName: "paciente teste",
		birthDate: null,
		guardianName: null,
		guardianSearchName: null,
		guardianPhone: null,
		notes: null,
		active: true,
	});
	return id;
}

/** Terms of a receipt for an appointment without partner. */
const NO_TERMS = {
	partnerId: null,
	commissionRateBps: 0,
};

function appointmentFor(patientId: string): NewAppointment {
	return {
		id: newId(),
		date: "2027-03-10",
		patientId,
		procedureId: null,
		partnerId: null,
		amountCents: 40_000,
		hasInvoice: false,
		taxRateBps: 600,
		commissionRateBps: 0,
		materialCents: 0,
		notes: null,
	};
}

describe("clinic isolation in the database", () => {
	it("refuses an appointment that points to another clinic's patient", async () => {
		const foreignPatientId = await seedPatient(other.clinic.id);
		await expect(
			repos.appointments.insert(mine.clinic.id, appointmentFor(foreignPatientId)),
		).rejects.toThrow(/FOREIGN KEY/);
		expect(await repos.appointments.list(mine.clinic.id, { order: "newest" })).toEqual(
			[],
		);
	});

	it("refuses a receipt that points to another clinic's appointment", async () => {
		const appointment = appointmentFor(await seedPatient(other.clinic.id));
		await repos.appointments.insert(other.clinic.id, appointment);
		const receipt = {
			id: newId(),
			appointmentId: appointment.id,
			date: "2027-03-11",
			amountCents: 1000,
			paymentMethodId: null,
			notes: null,
			terms: NO_TERMS,
		};
		await expect(repos.receipts.insert(mine.clinic.id, receipt)).rejects.toThrow(
			/FOREIGN KEY/,
		);
	});

	it("keeps receipts when their appointment is deleted behind the use case's back", async () => {
		const appointment = appointmentFor(await seedPatient(mine.clinic.id));
		await repos.appointments.insert(mine.clinic.id, appointment);
		await repos.receipts.insert(mine.clinic.id, {
			id: newId(),
			appointmentId: appointment.id,
			date: "2027-03-11",
			amountCents: 1000,
			paymentMethodId: null,
			notes: null,
			terms: NO_TERMS,
		});
		await expect(
			repos.appointments.delete(mine.clinic.id, appointment.id),
		).rejects.toThrow(DomainError);
		expect(await repos.receipts.receivedFor(mine.clinic.id, appointment.id)).toBe(1000);
	});
});

describe("a patient's guardians", () => {
	it("are deleted with the patient, and only that patient's", async () => {
		const deleted = await seedPatient(mine.clinic.id);
		const kept = await seedPatient(mine.clinic.id);
		for (const patientId of [deleted, kept]) {
			await repos.patients.replaceGuardians(mine.clinic.id, patientId, [
				{
					relationship: "mother",
					name: "Mãe Teste",
					profession: null,
					workplace: null,
					cpf: null,
					phone: null,
					email: null,
					isContact: true,
				},
			]);
		}
		await repos.patients.delete(mine.clinic.id, deleted);
		const left = await app.db
			.select({ patientId: schema.patientGuardians.patientId })
			.from(schema.patientGuardians);
		expect(left).toEqual([{ patientId: kept }]);
	});
});

describe("check constraints", () => {
	it("refuses an appointment without a patient", async () => {
		const { patientId: _none, ...columns } = appointmentFor("unused");
		await expect(
			app.db.insert(schema.appointments).values({
				...columns,
				patientId: null as unknown as string,
				clinicId: mine.clinic.id,
				version: 1,
			}),
		).rejects.toThrow(/NOT NULL/);
	});

	it("refuses a receipt with no source, with two, or without its date", async () => {
		const patientId = await seedPatient(mine.clinic.id);
		const appointment = appointmentFor(patientId);
		await repos.appointments.insert(mine.clinic.id, appointment);
		const payer = { id: newId(), name: "Prefeitura Exemplo", notes: null };
		await repos.payers.insert(mine.clinic.id, { ...payer, active: true });
		const insert = (columns: Partial<typeof schema.receipts.$inferInsert>) =>
			app.db.insert(schema.receipts).values({
				id: newId(),
				clinicId: mine.clinic.id,
				amountCents: 1000,
				version: 1,
				...NO_TERMS,
				...columns,
			});
		const date = "2027-03-11";
		const refused = [
			{ date },
			{ date, appointmentId: appointment.id, payerId: payer.id },
			{ date, payerId: payer.id },
			{ appointmentId: appointment.id },
			{ payerId: payer.id, hasInvoice: false },
		];
		for (const columns of refused) {
			await expect(insert(columns)).rejects.toThrow(/receipts_source_check/);
		}
		await insert({ payerId: payer.id, expectedDate: date, hasInvoice: false });
	});

	it("refuses negative money and rates out of range", async () => {
		const patientId = await seedPatient(mine.clinic.id);
		const negative = { ...appointmentFor(patientId), amountCents: -1 };
		await expect(repos.appointments.insert(mine.clinic.id, negative)).rejects.toThrow(
			/entries_amount_check/,
		);
		const partner = { id: newId(), name: "Parceira A", commissionRateBps: 10_001 };
		await expect(
			repos.partners.insert(mine.clinic.id, { ...partner, active: true }),
		).rejects.toThrow(/partners_commission_rate_check/);
	});
});

describe("unique names", () => {
	const partner = (name: string) => ({
		id: newId(),
		name,
		commissionRateBps: 4000,
		active: true,
	});

	it("treats names that differ only in case or accents as the same", async () => {
		await repos.partners.insert(mine.clinic.id, partner("Ana"));
		const duplicate = repos.partners.insert(mine.clinic.id, partner("aná"));
		await expect(duplicate).rejects.toThrow(DomainError);
		await expect(duplicate).rejects.toThrow("Já existe um parceiro com esse nome.");
	});

	it("allows the same name in another clinic", async () => {
		await repos.partners.insert(mine.clinic.id, partner("Ana"));
		await repos.partners.insert(other.clinic.id, partner("Ana"));
		expect(await repos.partners.list(other.clinic.id)).toHaveLength(1);
	});

	it("refuses a rename onto a name in use, for every name list", async () => {
		const item = (name: string) => ({
			id: newId(),
			name,
			active: true,
			defaultAmountCents: null,
		});
		for (const list of [repos.procedures, repos.paymentMethods]) {
			const second = item("Cartão");
			await list.insert(mine.clinic.id, item("Pix"));
			await list.insert(mine.clinic.id, second);
			await expect(
				list.update(mine.clinic.id, second.id, { name: "PIX" }),
			).rejects.toThrow(DomainError);
		}
		await repos.payers.insert(mine.clinic.id, {
			id: newId(),
			name: "Prefeitura Exemplo",
			notes: null,
			active: true,
		});
		await expect(
			repos.payers.insert(mine.clinic.id, {
				id: newId(),
				name: "prefeitura  exemplo",
				notes: null,
				active: true,
			}),
		).rejects.toThrow("Já existe um pagador com esse nome.");
	});

	it("lists by name ignoring accents and case", async () => {
		for (const name of ["Zeca", "Ágata", "bruno"]) {
			await repos.partners.insert(mine.clinic.id, partner(name));
		}
		const names = (await repos.partners.list(mine.clinic.id)).map((row) => row.name);
		expect(names).toEqual(["Ágata", "bruno", "Zeca"]);
	});
});

describe("transaction", () => {
	const partner = () => ({
		id: newId(),
		name: "Parceira A",
		commissionRateBps: 4000,
		active: true,
	});

	it("commits everything when the work finishes", async () => {
		const result = await repos.transaction(async (tx) => {
			await tx.partners.insert(mine.clinic.id, partner());
			return "done";
		});
		expect(result).toBe("done");
		expect(await repos.partners.list(mine.clinic.id)).toHaveLength(1);
	});

	it("writes nothing when the work fails after writing", async () => {
		const failing = repos.transaction(async (tx) => {
			await tx.partners.insert(mine.clinic.id, partner());
			await seedPatientWith(tx, mine.clinic.id);
			throw new Error("boom");
		});
		await expect(failing).rejects.toThrow("boom");
		expect(await repos.partners.list(mine.clinic.id)).toEqual([]);
		expect(await app.db.select().from(schema.patients)).toEqual([]);
	});

	it("joins the open transaction when nested", async () => {
		const failing = repos.transaction(async (tx) => {
			await tx.transaction((inner) => inner.partners.insert(mine.clinic.id, partner()));
			throw new Error("boom");
		});
		await expect(failing).rejects.toThrow("boom");
		expect(await repos.partners.list(mine.clinic.id)).toEqual([]);
	});

	it("keeps other work out until it ends", async () => {
		const seen: number[] = [];
		const writing = repos.transaction(async (tx) => {
			await tx.partners.insert(mine.clinic.id, partner());
			// Let the concurrent read below run, if anything would let it.
			await new Promise((resolve) => setTimeout(resolve, 5));
			throw new Error("boom");
		});
		const reading = repos.partners
			.list(mine.clinic.id)
			.then((rows) => seen.push(rows.length));
		await expect(writing).rejects.toThrow("boom");
		await reading;
		// The read waited for the rollback: it never saw the uncommitted partner.
		expect(seen).toEqual([0]);
	});

	it("runs concurrent transactions one after the other", async () => {
		const add = (name: string) =>
			repos.transaction(async (tx) => {
				const count = (await tx.partners.list(mine.clinic.id)).length;
				await new Promise((resolve) => setTimeout(resolve, 2));
				await tx.partners.insert(mine.clinic.id, { ...partner(), name });
				return count;
			});
		expect(await Promise.all([add("Parceira A"), add("Parceira B")])).toEqual([0, 1]);
	});

	it("fails loudly when the work uses the outer repositories", async () => {
		const misuse = repos.transaction(() => repos.partners.list(mine.clinic.id));
		await expect(misuse).rejects.toThrow("from inside a transaction");
	});
});

async function seedPatientWith(tx: Repositories, clinicId: string): Promise<void> {
	await tx.patients.insert(clinicId, {
		id: newId(),
		name: "Paciente Teste",
		searchName: "paciente teste",
		birthDate: null,
		guardianName: null,
		guardianSearchName: null,
		guardianPhone: null,
		notes: null,
		active: true,
	});
}
