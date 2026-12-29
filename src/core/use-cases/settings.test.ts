import { beforeEach, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import { createAppointment } from "./appointments.ts";
import {
	getClinicSettings,
	getOwnAccount,
	listClinicMembers,
	updateClinicSettings,
} from "./clinic-settings.ts";
import type { ClinicContext } from "./context.ts";
import { resolveClinicContext } from "./context.ts";
import {
	createPartner,
	listPartners,
	setPartnerActive,
	updatePartner,
} from "./partners.ts";
import { createPatient } from "./patients.ts";
import {
	createPaymentMethod,
	listPaymentMethods,
	renamePaymentMethod,
	setPaymentMethodActive,
} from "./payment-methods.ts";
import {
	createProcedure,
	listProcedures,
	setProcedureActive,
	updateProcedure,
} from "./procedures.ts";

let app: TestApp;
let context: ClinicContext;
let other: ClinicContext;

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	other = await app.seedClinic("outra", "user-2");
});

describe("clinic settings", () => {
	it("updates name, tax rate, alert days and theme of this clinic only", async () => {
		await updateClinicSettings(app.repos, context, {
			name: "  Clínica Exemplo  ",
			taxRateBps: 650,
			followUpAlertDays: 30,
			theme: "ceu",
			transferDueDay: 10,
		});
		const fresh = await resolveClinicContext(app.repos, {
			clinicSlug: "exemplo",
			userId: "user-1",
		});
		expect(getClinicSettings(fresh)).toEqual({
			name: "Clínica Exemplo",
			taxRateBps: 650,
			followUpAlertDays: 30,
			theme: "ceu",
			transferDueDay: 10,
		});
		const untouched = await app.repos.clinics.findBySlug(other.clinic.slug);
		expect(untouched).toMatchObject({
			name: "Clínica outra",
			taxRateBps: 600,
			theme: "lavanda",
		});
	});

	it("starts every clinic on Lavanda", () => {
		expect(getClinicSettings(context).theme).toBe("lavanda");
	});

	it("rejects rates outside 0–100%, bad alert days and themes not offered", async () => {
		const valid = {
			name: "Clínica Exemplo",
			taxRateBps: 600,
			followUpAlertDays: 15,
			theme: "menta",
			transferDueDay: 10,
		};
		for (const bad of [
			{ taxRateBps: -1 },
			{ taxRateBps: 10_001 },
			{ taxRateBps: 6.5 },
			{ followUpAlertDays: -1 },
			{ followUpAlertDays: 366 },
			{ name: "   " },
			{ theme: "pessego" },
			{ theme: "Lavanda" },
			{ theme: undefined },
			{ transferDueDay: 0 },
			{ transferDueDay: 32 },
			{ transferDueDay: 10.5 },
			{ transferDueDay: undefined },
		]) {
			await expect(
				updateClinicSettings(app.repos, context, { ...valid, ...bad }),
			).rejects.toThrow();
		}
	});

	it("lists only the members of the clinic", async () => {
		expect(await listClinicMembers(app.repos, context)).toEqual([
			{
				userId: "user-1",
				name: "Pessoa user-1",
				email: "user-1@example.test",
				role: "owner",
			},
		]);
	});

	it("shows each user their own account, without the user id", async () => {
		await app.repos.clinics.addMember(context.clinic.id, "user-2", "admin");
		expect(await getOwnAccount(app.repos, context)).toEqual({
			name: "Pessoa user-1",
			email: "user-1@example.test",
			role: "owner",
		});
		const guest = await resolveClinicContext(app.repos, {
			clinicSlug: "exemplo",
			userId: "user-2",
		});
		expect(await getOwnAccount(app.repos, guest)).toEqual({
			name: "Pessoa user-2",
			email: "user-2@example.test",
			role: "admin",
		});
	});
});

describe("partners", () => {
	it("creates, lists, edits and deactivates", async () => {
		const { id } = await createPartner(app.repos, context, {
			name: " Parceira A ",
			commissionRateBps: 4000,
		});
		await createPartner(app.repos, context, {
			name: "Parceira B",
			commissionRateBps: 0,
		});
		await updatePartner(app.repos, context, {
			id,
			name: "Parceira A",
			commissionRateBps: 4550,
		});
		await setPartnerActive(app.repos, context, { id, active: false });

		expect(await listPartners(app.repos, context)).toMatchObject([
			{ id, name: "Parceira A", commissionRateBps: 4550, active: false },
			{ name: "Parceira B", commissionRateBps: 0, active: true },
		]);
		expect(await listPartners(app.repos, context, { activeOnly: true })).toMatchObject([
			{ name: "Parceira B" },
		]);
	});

	it("keeps the frozen rate on existing appointments when the commission changes", async () => {
		const { id: partnerId } = await createPartner(app.repos, context, {
			name: "Parceira A",
			commissionRateBps: 4000,
		});
		const patient = await createPatient(app.repos, context, { name: "Paciente Teste" });
		if (patient.status !== "created") throw new Error("patient not created");
		const appointmentInput = {
			date: "2027-03-10",
			patientId: patient.id,
			partnerId,
			amountCents: 40_000,
			hasInvoice: false,
		};
		const before = await createAppointment(app.repos, context, appointmentInput);

		await updatePartner(app.repos, context, {
			id: partnerId,
			name: "Parceira A",
			commissionRateBps: 5000,
		});
		const after = await createAppointment(app.repos, context, appointmentInput);

		const clinicId = context.clinic.id;
		expect(await app.repos.appointments.findById(clinicId, before.id)).toMatchObject({
			commissionRateBps: 4000,
		});
		expect(await app.repos.appointments.findById(clinicId, after.id)).toMatchObject({
			commissionRateBps: 5000,
		});
	});

	it("keeps the frozen tax rate on existing appointments when the clinic rate changes", async () => {
		const patient = await createPatient(app.repos, context, { name: "Paciente Teste" });
		if (patient.status !== "created") throw new Error("patient not created");
		const { id } = await createAppointment(app.repos, context, {
			date: "2027-03-10",
			patientId: patient.id,
			amountCents: 40_000,
			hasInvoice: true,
		});
		await updateClinicSettings(app.repos, context, {
			name: "Clínica Exemplo",
			taxRateBps: 900,
			followUpAlertDays: 15,
			theme: "lavanda",
			transferDueDay: 10,
		});
		expect(await app.repos.appointments.findById(context.clinic.id, id)).toMatchObject({
			taxRateBps: 600,
		});
	});

	it("rejects commission outside 0–100%", async () => {
		for (const commissionRateBps of [-1, 10_001, 40.5]) {
			await expect(
				createPartner(app.repos, context, { name: "Parceira A", commissionRateBps }),
			).rejects.toThrow();
		}
	});

	it("rejects a repeated name in the same clinic, ignoring case and accents", async () => {
		const { id } = await createPartner(app.repos, context, {
			name: "Parceira Á",
			commissionRateBps: 4000,
		});
		const second = await createPartner(app.repos, context, {
			name: "Parceira B",
			commissionRateBps: 3000,
		});
		await expect(
			createPartner(app.repos, context, {
				name: "parceira a",
				commissionRateBps: 1000,
			}),
		).rejects.toMatchObject({ code: "invalid" });
		await expect(
			updatePartner(app.repos, context, {
				id: second.id,
				name: "PARCEIRA A",
				commissionRateBps: 3000,
			}),
		).rejects.toMatchObject({ code: "invalid" });
		// Keeping its own name is not a conflict.
		await updatePartner(app.repos, context, {
			id,
			name: "Parceira A",
			commissionRateBps: 4000,
		});
		// Another clinic may use the same name.
		await createPartner(app.repos, other, {
			name: "Parceira A",
			commissionRateBps: 2000,
		});
	});

	it("does not let another clinic read or change a partner", async () => {
		const { id } = await createPartner(app.repos, context, {
			name: "Parceira A",
			commissionRateBps: 4000,
		});
		expect(await listPartners(app.repos, other)).toEqual([]);
		expect(await app.repos.partners.findById(other.clinic.id, id)).toBeNull();
		await expect(
			updatePartner(app.repos, other, {
				id,
				name: "Invadida",
				commissionRateBps: 0,
			}),
		).rejects.toMatchObject({ code: "not_found" });
		await expect(
			setPartnerActive(app.repos, other, { id, active: false }),
		).rejects.toMatchObject({ code: "not_found" });
		// Even calling the repository directly with the wrong clinic changes nothing.
		await app.repos.partners.update(other.clinic.id, id, { name: "Invadida" });
		expect(await listPartners(app.repos, context)).toMatchObject([
			{ id, name: "Parceira A", commissionRateBps: 4000, active: true },
		]);
	});
});

describe("procedures and payment methods", () => {
	it("lists by name, renames and deactivates procedures", async () => {
		const first = await createProcedure(app.repos, context, { name: "Profilaxia" });
		const second = await createProcedure(app.repos, context, { name: "Avaliação" });
		await updateProcedure(app.repos, context, { id: first.id, name: "Limpeza" });
		await setProcedureActive(app.repos, context, { id: second.id, active: false });

		expect(await listProcedures(app.repos, context)).toEqual([
			{ id: second.id, name: "Avaliação", active: false, defaultAmountCents: null },
			{ id: first.id, name: "Limpeza", active: true, defaultAmountCents: null },
		]);
		expect(await listProcedures(app.repos, context, { activeOnly: true })).toHaveLength(
			1,
		);
		await expect(
			createProcedure(app.repos, context, { name: "avaliacao" }),
		).rejects.toMatchObject({ code: "invalid" });
		await expect(
			updateProcedure(app.repos, context, { id: first.id, name: "AVALIAÇÃO" }),
		).rejects.toMatchObject({ code: "invalid" });
		await expect(createProcedure(app.repos, context, { name: "" })).rejects.toThrow();
	});

	it("orders by name whatever the order of registration, ignoring case and accents", async () => {
		for (const name of ["Restauração", "órtese", "Limpeza", "Aplicação de flúor"]) {
			await createProcedure(app.repos, context, { name });
			await createPaymentMethod(app.repos, context, { name });
		}
		const sorted = ["Aplicação de flúor", "Limpeza", "órtese", "Restauração"];
		const names = (items: { name: string }[]) => items.map((item) => item.name);
		expect(names(await listProcedures(app.repos, context))).toEqual(sorted);
		expect(names(await listPaymentMethods(app.repos, context))).toEqual(sorted);
	});

	it("keeps an optional usual price per procedure, in cents", async () => {
		const { id } = await createProcedure(app.repos, context, {
			name: "Limpeza",
			defaultAmountCents: 18_050,
		});
		const price = async () =>
			(await listProcedures(app.repos, context))[0]?.defaultAmountCents;
		expect(await price()).toBe(18_050);
		// An edit that does not speak of the price leaves it.
		await updateProcedure(app.repos, context, { id, name: "Profilaxia" });
		await setProcedureActive(app.repos, context, { id, active: true });
		expect(await price()).toBe(18_050);
		await updateProcedure(app.repos, context, {
			id,
			name: "Profilaxia",
			defaultAmountCents: null,
		});
		expect(await price()).toBeNull();
		for (const defaultAmountCents of [0, -1, 10.5]) {
			await expect(
				updateProcedure(app.repos, context, {
					id,
					name: "Profilaxia",
					defaultAmountCents,
				}),
			).rejects.toThrow();
		}
	});

	it("lists by name, renames and deactivates payment methods", async () => {
		const first = await createPaymentMethod(app.repos, context, { name: "Pix" });
		const second = await createPaymentMethod(app.repos, context, { name: "Dinheiro" });
		await renamePaymentMethod(app.repos, context, { id: second.id, name: "Espécie" });
		await setPaymentMethodActive(app.repos, context, { id: first.id, active: false });

		expect(await listPaymentMethods(app.repos, context)).toEqual([
			{ id: second.id, name: "Espécie", active: true },
			{ id: first.id, name: "Pix", active: false },
		]);
		await expect(
			createPaymentMethod(app.repos, context, { name: "PIX" }),
		).rejects.toMatchObject({ code: "invalid" });
	});

	it("does not let another clinic read or change them", async () => {
		const procedure = await createProcedure(app.repos, context, { name: "Profilaxia" });
		const method = await createPaymentMethod(app.repos, context, { name: "Pix" });

		expect(await listProcedures(app.repos, other)).toEqual([]);
		expect(await listPaymentMethods(app.repos, other)).toEqual([]);
		await expect(
			updateProcedure(app.repos, other, { id: procedure.id, name: "Invadido" }),
		).rejects.toMatchObject({ code: "not_found" });
		await expect(
			setProcedureActive(app.repos, other, { id: procedure.id, active: false }),
		).rejects.toMatchObject({ code: "not_found" });
		await expect(
			renamePaymentMethod(app.repos, other, { id: method.id, name: "Invadido" }),
		).rejects.toMatchObject({ code: "not_found" });
		await expect(
			setPaymentMethodActive(app.repos, other, { id: method.id, active: false }),
		).rejects.toMatchObject({ code: "not_found" });
		// The same names are free in the other clinic.
		await createProcedure(app.repos, other, { name: "Profilaxia" });
		await createPaymentMethod(app.repos, other, { name: "Pix" });
	});
});
