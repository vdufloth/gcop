import { beforeEach, describe, expect, it } from "vitest";
import { createTestApp, TEST_NOW, type TestApp } from "../../test-support/test-app.ts";
import { updateClinicSettings } from "./clinic-settings.ts";
import { type ClinicContext, resolveClinicContext } from "./context.ts";
import {
	type CreateEntryInput,
	createEntry,
	deleteEntry,
	getEntry,
	type ListEntriesInput,
	listEntries,
	listEntriesOf,
	listOpenEntries,
	type UpdateEntryInput,
	updateEntry,
} from "./entries.ts";
import { createPartner, setPartnerActive, updatePartner } from "./partners.ts";
import { createPatient } from "./patients.ts";
import { createPayer, setPayerActive } from "./payers.ts";
import { createProcedure, setProcedureActive } from "./procedures.ts";
import { deleteReceipt, registerReceipt } from "./receipts.ts";

/** Ids of the invented records one clinic starts with. */
interface Registry {
	patientId: string;
	partnerId: string;
	procedureId: string;
	payerId: string;
}

type AppointmentInput = Extract<CreateEntryInput, { kind: "appointment" }>;
type ContractInput = Extract<CreateEntryInput, { kind: "contract" }>;

let app: TestApp;
let context: ClinicContext;
let other: ClinicContext;
let mine: Registry;
let theirs: Registry;

async function seedPatient(clinic: ClinicContext, name: string): Promise<string> {
	const created = await createPatient(app.repos, clinic, {
		name,
		allowDuplicate: true,
	});
	if (created.status !== "created") throw new Error(`Patient ${name} was not created`);
	return created.id;
}

async function seedRegistry(clinic: ClinicContext, suffix: string): Promise<Registry> {
	const partner = await createPartner(app.repos, clinic, {
		name: `Parceira ${suffix}`,
		commissionRateBps: 4000,
	});
	const procedure = await createProcedure(app.repos, clinic, {
		name: `Procedimento ${suffix}`,
	});
	const payer = await createPayer(app.repos, clinic, { name: `Prefeitura ${suffix}` });
	return {
		patientId: await seedPatient(clinic, `Paciente Teste ${suffix}`),
		partnerId: partner.id,
		procedureId: procedure.id,
		payerId: payer.id,
	};
}

/** An appointment of 400,00 with invoice and partner, unless overridden. */
function appointment(overrides: Partial<AppointmentInput> = {}): AppointmentInput {
	return {
		kind: "appointment",
		date: "2027-03-10",
		patientId: mine.patientId,
		partnerId: mine.partnerId,
		amountCents: 40_000,
		hasInvoice: true,
		...overrides,
	};
}

/** A contract of 1.000,00 without invoice, unless overridden. */
function contract(overrides: Partial<ContractInput> = {}): ContractInput {
	return {
		kind: "contract",
		date: "2027-03-31",
		payerId: mine.payerId,
		amountCents: 100_000,
		hasInvoice: false,
		...overrides,
	};
}

async function stored(id: string) {
	const entry = await app.repos.entries.findById(context.clinic.id, id);
	if (!entry) throw new Error(`Entry ${id} is missing`);
	return entry;
}

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	other = await app.seedClinic("outra", "user-2");
	mine = await seedRegistry(context, "A");
	theirs = await seedRegistry(other, "B");
});

describe("createEntry", () => {
	it("stores an appointment with the frozen rates and no contract fields", async () => {
		const { id } = await createEntry(
			app.repos,
			context,
			appointment({
				procedureId: mine.procedureId,
				materialCents: 5000,
				notes: " Obs ",
			}),
		);
		expect(await stored(id)).toMatchObject({
			kind: "appointment",
			patientId: mine.patientId,
			procedureId: mine.procedureId,
			payerId: null,
			taxRateBps: 600,
			commissionRateBps: 4000,
			materialCents: 5000,
			notes: "Obs",
		});
	});

	it("accepts a commission typed for this entry only", async () => {
		const { id } = await createEntry(
			app.repos,
			context,
			appointment({ commissionRateBps: 2500 }),
		);
		expect((await stored(id)).commissionRateBps).toBe(2500);
	});

	it("rejects a typed commission when there is no partner", async () => {
		await expect(
			createEntry(
				app.repos,
				context,
				appointment({ partnerId: null, commissionRateBps: 2500 }),
			),
		).rejects.toThrow("Comissão informada sem parceiro.");
	});

	it("requires a positive amount", async () => {
		const attempt = (amountCents: number) =>
			createEntry(app.repos, context, appointment({ amountCents }));
		const message = "O valor do lançamento deve ser maior que zero.";
		await expect(attempt(0)).rejects.toThrow(message);
		await expect(attempt(-1)).rejects.toThrow(message);
		await expect(attempt(10.5)).rejects.toThrow("Valor inválido.");
	});

	it("does not accept material above the amount", async () => {
		const attempt = (materialCents: number) =>
			createEntry(app.repos, context, appointment({ materialCents }));
		await expect(attempt(40_001)).rejects.toThrow(
			"O material a repassar não pode ser maior que o valor do lançamento.",
		);
		await expect(attempt(-1)).rejects.toThrow(
			"O material a repassar não pode ser negativo.",
		);
		await attempt(40_000);
	});

	it("answers invalid fields with a message in Portuguese", async () => {
		const attempt = (overrides: Partial<AppointmentInput>) =>
			createEntry(app.repos, context, appointment(overrides));
		await expect(attempt({ patientId: "" })).rejects.toThrow("Escolha o paciente.");
		await expect(attempt({ date: "2027-02-30" })).rejects.toThrow("Data inválida.");
		await expect(attempt({ commissionRateBps: 10_001 })).rejects.toThrow(
			"O percentual deve ficar entre 0% e 100%.",
		);
		await expect(
			createEntry(app.repos, context, { kind: "outro" } as unknown as CreateEntryInput),
		).rejects.toThrow("Tipo de lançamento inválido.");
	});

	it("rejects inactive partner, procedure and payer", async () => {
		await setPartnerActive(app.repos, context, { id: mine.partnerId, active: false });
		await setProcedureActive(app.repos, context, {
			id: mine.procedureId,
			active: false,
		});
		await setPayerActive(app.repos, context, { id: mine.payerId, active: false });
		await expect(createEntry(app.repos, context, appointment())).rejects.toThrow(
			"Esse parceiro está inativo.",
		);
		await expect(
			createEntry(
				app.repos,
				context,
				appointment({ partnerId: null, procedureId: mine.procedureId }),
			),
		).rejects.toThrow("Esse procedimento está inativo.");
		await expect(createEntry(app.repos, context, contract())).rejects.toThrow(
			"Esse pagador está inativo.",
		);
	});
});

describe("updateEntry: frozen rates", () => {
	let entryId: string;

	/** The entry as an edit form would send it back, plus the changes. */
	async function edit(changes: Partial<AppointmentInput>): Promise<void> {
		const { version } = await stored(entryId);
		await updateEntry(app.repos, context, {
			id: entryId,
			version,
			...appointment(changes),
		});
	}

	beforeEach(async () => {
		({ id: entryId } = await createEntry(app.repos, context, appointment()));
		// Settings change after the entry exists.
		await updatePartner(app.repos, context, {
			id: mine.partnerId,
			name: "Parceira A",
			commissionRateBps: 5000,
		});
		await updateClinicSettings(app.repos, context, {
			name: "Clínica exemplo",
			taxRateBps: 900,
			followUpAlertDays: 15,
			theme: "lavanda",
		});
		context = await resolveClinicContext(app.repos, {
			clinicSlug: "exemplo",
			userId: "user-1",
			now: TEST_NOW,
		});
	});

	it("keeps tax and commission rates when other fields change", async () => {
		await edit({ amountCents: 50_000, date: "2027-03-12", notes: "Ajuste" });
		expect(await stored(entryId)).toMatchObject({
			amountCents: 50_000,
			date: "2027-03-12",
			notes: "Ajuste",
			taxRateBps: 600,
			commissionRateBps: 4000,
		});
	});

	it("uses the frozen tax rate when the invoice flag is toggled", async () => {
		await edit({ hasInvoice: false });
		expect(await stored(entryId)).toMatchObject({ hasInvoice: false, taxRateBps: 600 });
		await edit({ hasInvoice: true });
		const detail = await getEntry(app.repos, context, { id: entryId });
		expect(detail.entry.taxRateBps).toBe(600);
		expect(detail.forecast.taxCents).toBe(2400);
	});

	it("re-freezes the current rate of a different partner", async () => {
		const second = await createPartner(app.repos, context, {
			name: "Parceira C",
			commissionRateBps: 3000,
		});
		await edit({ partnerId: second.id });
		expect(await stored(entryId)).toMatchObject({
			partnerId: second.id,
			commissionRateBps: 3000,
		});
		// Back to the first partner: its rate today, not the one frozen before.
		await edit({ partnerId: mine.partnerId });
		expect((await stored(entryId)).commissionRateBps).toBe(5000);
	});

	it("drops the commission when the partner is removed", async () => {
		await edit({ partnerId: null });
		expect(await stored(entryId)).toMatchObject({
			partnerId: null,
			commissionRateBps: 0,
		});
		await expect(edit({ partnerId: null, commissionRateBps: 1000 })).rejects.toThrow(
			"Comissão informada sem parceiro.",
		);
	});

	it("accepts a commission typed for this entry", async () => {
		await edit({ commissionRateBps: 3550 });
		expect((await stored(entryId)).commissionRateBps).toBe(3550);
		// A later edit without a typed rate keeps what is stored.
		await edit({ notes: "Sem mexer na comissão" });
		expect((await stored(entryId)).commissionRateBps).toBe(3550);
	});

	it("keeps an inactive partner and procedure that were already on the entry", async () => {
		await edit({ procedureId: mine.procedureId });
		await setPartnerActive(app.repos, context, { id: mine.partnerId, active: false });
		await setProcedureActive(app.repos, context, {
			id: mine.procedureId,
			active: false,
		});
		await edit({ procedureId: mine.procedureId, amountCents: 45_000 });
		expect(await stored(entryId)).toMatchObject({
			partnerId: mine.partnerId,
			procedureId: mine.procedureId,
			commissionRateBps: 4000,
			amountCents: 45_000,
		});
	});

	it("applies the same amount rules as a new entry", async () => {
		await expect(edit({ amountCents: 0 })).rejects.toThrow(
			"O valor do lançamento deve ser maior que zero.",
		);
		await expect(edit({ materialCents: 40_001 })).rejects.toThrow(
			"O material a repassar não pode ser maior que o valor do lançamento.",
		);
	});

	it("does not change the kind", async () => {
		await expect(
			updateEntry(app.repos, context, { id: entryId, version: 1, ...contract() }),
		).rejects.toThrow("O tipo do lançamento não pode ser alterado.");
		expect((await stored(entryId)).kind).toBe("appointment");
	});
});

describe("contract entries", () => {
	it("stores payer, description and duration, and edits them", async () => {
		const input = contract({
			description: "Horas de março",
			durationMinutes: 1200,
			hasInvoice: true,
		});
		const { id } = await createEntry(app.repos, context, input);
		expect(await stored(id)).toMatchObject({ durationMinutes: 1200, patientId: null });
		await setPayerActive(app.repos, context, { id: mine.payerId, active: false });
		await updateEntry(app.repos, context, {
			id,
			version: 1,
			...input,
			durationMinutes: null,
		});
		const detail = await getEntry(app.repos, context, { id });
		expect(detail.entry).toMatchObject({
			kind: "contract",
			payerName: "Prefeitura A",
			patientName: null,
			description: "Horas de março",
			durationMinutes: null,
			commissionRateBps: 0,
		});
		const ofPayer = await listEntriesOf(app.repos, context, { payerId: mine.payerId });
		expect(ofPayer.map((entry) => entry.id)).toEqual([id]);
	});
});

describe("listing", () => {
	let openId: string;
	let partialId: string;
	let paidId: string;

	beforeEach(async () => {
		({ id: openId } = await createEntry(app.repos, context, appointment()));
		({ id: partialId } = await createEntry(
			app.repos,
			context,
			appointment({ date: "2027-03-20", partnerId: null, amountCents: 30_000 }),
		));
		({ id: paidId } = await createEntry(
			app.repos,
			context,
			contract({ date: "2027-03-05" }),
		));
		await createEntry(app.repos, context, appointment({ date: "2027-04-01" }));
		await registerReceipt(app.repos, context, {
			entryId: partialId,
			date: "2027-03-21",
			amountCents: 10_000,
		});
		// Received in another month: still counts for the entry's balance.
		await registerReceipt(app.repos, context, {
			entryId: paidId,
			date: "2027-04-02",
			amountCents: 100_000,
		});
	});

	it("lists a month newest first with names, status and totals", async () => {
		const month = await listEntries(app.repos, context, { month: "2027-03" });
		expect(month.entries.map((entry) => entry.id)).toEqual([partialId, openId, paidId]);
		expect(month.entries.map((entry) => entry.settlement.status)).toEqual([
			"partial",
			"open",
			"paid",
		]);
		expect(month.entries[1]).toMatchObject({
			patientName: "Paciente Teste A",
			partnerName: "Parceira A",
			procedureName: null,
		});
		expect(month.totals).toEqual({
			count: 3,
			billedCents: 170_000,
			receivedCents: 110_000,
			openCents: 60_000,
			overpaidCents: 0,
		});
	});

	it("filters by status, kind and partner", async () => {
		const idsOf = async (filter: ListEntriesInput) => {
			const month = await listEntries(app.repos, context, {
				month: "2027-03",
				...filter,
			});
			return month.entries.map((entry) => entry.id);
		};
		expect(await idsOf({ status: "open" })).toEqual([openId]);
		expect(await idsOf({ status: "partial" })).toEqual([partialId]);
		expect(await idsOf({ status: "paid" })).toEqual([paidId]);
		expect(await idsOf({ kind: "contract" })).toEqual([paidId]);
		expect(await idsOf({ partnerId: mine.partnerId })).toEqual([openId]);
		expect(await idsOf({ partnerId: mine.partnerId, status: "paid" })).toEqual([]);
	});

	it("defaults to the month of the context's today", async () => {
		expect(context.today).toBe("2027-03-15");
		const month = await listEntries(app.repos, context);
		expect(month.month).toBe("2027-03");
		expect(month.entries).toHaveLength(3);
	});

	it("lists entries with a balance from any month, oldest first", async () => {
		const open = await listOpenEntries(app.repos, context);
		expect(open.entries.map((entry) => entry.date)).toEqual([
			"2027-03-10",
			"2027-03-20",
			"2027-04-01",
		]);
		expect(open.hasMore).toBe(false);
		const capped = await listOpenEntries(app.repos, context, { limit: 2 });
		expect(capped.entries).toHaveLength(2);
		expect(capped.hasMore).toBe(true);
	});

	it("searches open entries by patient or payer name, ignoring accents", async () => {
		const joana = await seedPatient(context, "Joana Sebastião");
		await createEntry(app.repos, context, appointment({ patientId: joana }));
		const found = await listOpenEntries(app.repos, context, { query: "SEBASTIAO" });
		expect(found.entries.map((entry) => entry.patientName)).toEqual([
			"Joana Sebastião",
		]);
		const paidPayer = await listOpenEntries(app.repos, context, {
			query: "prefeitura",
		});
		expect(paidPayer.entries).toEqual([]);
	});

	it("gives the history of a patient", async () => {
		const history = await listEntriesOf(app.repos, context, {
			patientId: mine.patientId,
		});
		expect(history.map((entry) => entry.date)).toEqual([
			"2027-04-01",
			"2027-03-20",
			"2027-03-10",
		]);
	});

	it("shows forecast, settlement and receipts in the detail", async () => {
		const detail = await getEntry(app.repos, context, { id: partialId });
		expect(detail.entry.settlement).toEqual({
			receivedCents: 10_000,
			openCents: 20_000,
			overpaidCents: 0,
			status: "partial",
		});
		expect(detail.forecast).toEqual({
			taxCents: 1800,
			commissionCents: 0,
			transferCents: 0,
			profitCents: 28_200,
		});
		expect(detail.receipts).toMatchObject([
			{ amountCents: 10_000, breakdown: { taxCents: 600, profitCents: 9400 } },
		]);
	});
});

describe("deleteEntry", () => {
	it("deletes an entry without receipts", async () => {
		const { id } = await createEntry(app.repos, context, appointment());
		await deleteEntry(app.repos, context, { id });
		await expect(getEntry(app.repos, context, { id })).rejects.toMatchObject({
			code: "not_found",
		});
	});

	it("refuses while the entry has receipts", async () => {
		const { id } = await createEntry(app.repos, context, appointment());
		const receipt = await registerReceipt(app.repos, context, {
			entryId: id,
			date: "2027-03-10",
			amountCents: 100,
		});
		await expect(deleteEntry(app.repos, context, { id })).rejects.toThrow(
			"Este lançamento tem recebimentos.",
		);
		await deleteReceipt(app.repos, context, { id: receipt.id });
		await deleteEntry(app.repos, context, { id });
	});

	it("refuses while a follow-up points to the entry", async () => {
		const { id } = await createEntry(app.repos, context, appointment());
		await app.seedFollowUp(context.clinic.id, {
			patientId: mine.patientId,
			entryId: id,
		});
		await expect(deleteEntry(app.repos, context, { id })).rejects.toThrow(
			"Este lançamento tem retornos vinculados.",
		);
		expect(await stored(id)).toBeTruthy();
	});
});

describe("tenant isolation", () => {
	let entryId: string;
	let contractId: string;

	beforeEach(async () => {
		({ id: entryId } = await createEntry(app.repos, context, appointment()));
		({ id: contractId } = await createEntry(app.repos, context, contract()));
	});

	it("does not let another clinic read an entry", async () => {
		await expect(getEntry(app.repos, other, { id: entryId })).rejects.toMatchObject({
			code: "not_found",
		});
		const month = await listEntries(app.repos, other, { month: "2027-03" });
		expect(month.entries).toEqual([]);
		const byPartner = await listEntries(app.repos, other, {
			month: "2027-03",
			partnerId: mine.partnerId,
		});
		expect(byPartner.entries).toEqual([]);
		expect((await listOpenEntries(app.repos, other)).entries).toEqual([]);
		expect(
			await listEntriesOf(app.repos, other, { patientId: mine.patientId }),
		).toEqual([]);
		expect(await listEntriesOf(app.repos, other, { payerId: mine.payerId })).toEqual(
			[],
		);
	});

	it("does not let another clinic edit or delete an entry", async () => {
		const foreignEdit: UpdateEntryInput = {
			id: entryId,
			version: 1,
			...appointment({ patientId: theirs.patientId, partnerId: null, amountCents: 1 }),
		};
		await expect(updateEntry(app.repos, other, foreignEdit)).rejects.toMatchObject({
			code: "not_found",
		});
		await expect(deleteEntry(app.repos, other, { id: entryId })).rejects.toMatchObject({
			code: "not_found",
		});
		// The repository itself filters by clinic too.
		await app.repos.entries.delete(other.clinic.id, entryId);
		expect(await app.repos.entries.findById(other.clinic.id, entryId)).toBeNull();
		expect(await app.repos.entries.findListItem(other.clinic.id, entryId)).toBeNull();
		expect(await stored(entryId)).toMatchObject({ amountCents: 40_000 });
	});

	it("refuses records of another clinic in a new entry", async () => {
		const attempt = (overrides: Partial<AppointmentInput>) =>
			createEntry(
				app.repos,
				other,
				appointment({ patientId: theirs.patientId, partnerId: null, ...overrides }),
			);
		await expect(attempt({ patientId: mine.patientId })).rejects.toMatchObject({
			code: "invalid",
			message: "Paciente não encontrado.",
		});
		await expect(attempt({ partnerId: mine.partnerId })).rejects.toMatchObject({
			code: "invalid",
			message: "Parceiro não encontrado.",
		});
		await expect(attempt({ procedureId: mine.procedureId })).rejects.toMatchObject({
			code: "invalid",
			message: "Procedimento não encontrado.",
		});
		await expect(createEntry(app.repos, other, contract())).rejects.toMatchObject({
			code: "invalid",
			message: "Pagador não encontrado.",
		});
		const month = await listEntries(app.repos, other, { month: "2027-03" });
		expect(month.entries).toEqual([]);
	});

	it("refuses records of another clinic when editing", async () => {
		const edit = (overrides: Partial<AppointmentInput>) =>
			updateEntry(app.repos, context, {
				id: entryId,
				version: 1,
				...appointment(overrides),
			});
		await expect(edit({ patientId: theirs.patientId })).rejects.toThrow(
			"Paciente não encontrado.",
		);
		await expect(edit({ partnerId: theirs.partnerId })).rejects.toThrow(
			"Parceiro não encontrado.",
		);
		await expect(edit({ procedureId: theirs.procedureId })).rejects.toThrow(
			"Procedimento não encontrado.",
		);
		await expect(
			updateEntry(app.repos, context, {
				id: contractId,
				version: 1,
				...contract({ payerId: theirs.payerId }),
			}),
		).rejects.toThrow("Pagador não encontrado.");
		expect(await stored(entryId)).toMatchObject({
			patientId: mine.patientId,
			partnerId: mine.partnerId,
			procedureId: null,
		});
		expect((await stored(contractId)).payerId).toBe(mine.payerId);
	});
});
