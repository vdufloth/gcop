import { beforeEach, describe, expect, it } from "vitest";
import { createTestApp, TEST_NOW, type TestApp } from "../../test-support/test-app.ts";
import {
	type CreateAppointmentInput,
	createAppointment,
	deleteAppointment,
	getAppointment,
	type ListAppointmentsInput,
	listAppointments,
	listAppointmentsOf,
	listOpenAppointments,
	type UpdateAppointmentInput,
	updateAppointment,
} from "./appointments.ts";
import { updateClinicSettings } from "./clinic-settings.ts";
import { type ClinicContext, resolveClinicContext } from "./context.ts";
import { createPartner, setPartnerActive, updatePartner } from "./partners.ts";
import { createPatient } from "./patients.ts";
import { createProcedure, setProcedureActive } from "./procedures.ts";
import { deleteReceipt, registerReceipt } from "./receipts.ts";

/** Ids of the invented records one clinic starts with. */
interface Registry {
	patientId: string;
	partnerId: string;
	procedureId: string;
}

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
	return {
		patientId: await seedPatient(clinic, `Paciente Teste ${suffix}`),
		partnerId: partner.id,
		procedureId: procedure.id,
	};
}

/** An appointment of 400,00 with invoice and partner, unless overridden. */
function appointment(
	overrides: Partial<CreateAppointmentInput> = {},
): CreateAppointmentInput {
	return {
		date: "2027-03-10",
		patientId: mine.patientId,
		partnerId: mine.partnerId,
		amountCents: 40_000,
		hasInvoice: true,
		...overrides,
	};
}

async function stored(id: string) {
	const appointment = await app.repos.appointments.findById(context.clinic.id, id);
	if (!appointment) throw new Error(`Appointment ${id} is missing`);
	return appointment;
}

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	other = await app.seedClinic("outra", "user-2");
	mine = await seedRegistry(context, "A");
	theirs = await seedRegistry(other, "B");
});

describe("createAppointment", () => {
	it("stores an appointment with the frozen rates", async () => {
		const { id } = await createAppointment(
			app.repos,
			context,
			appointment({
				procedureId: mine.procedureId,
				materialCents: 5000,
				notes: " Obs ",
			}),
		);
		expect(await stored(id)).toMatchObject({
			patientId: mine.patientId,
			procedureId: mine.procedureId,
			taxRateBps: 600,
			commissionRateBps: 4000,
			materialCents: 5000,
			notes: "Obs",
		});
	});

	it("accepts a commission typed for this appointment only", async () => {
		const { id } = await createAppointment(
			app.repos,
			context,
			appointment({ commissionRateBps: 2500 }),
		);
		expect((await stored(id)).commissionRateBps).toBe(2500);
	});

	it("rejects a typed commission when there is no partner", async () => {
		await expect(
			createAppointment(
				app.repos,
				context,
				appointment({ partnerId: null, commissionRateBps: 2500 }),
			),
		).rejects.toThrow("Comissão informada sem parceiro.");
	});

	it("requires a positive amount", async () => {
		const attempt = (amountCents: number) =>
			createAppointment(app.repos, context, appointment({ amountCents }));
		const message = "O valor do atendimento deve ser maior que zero.";
		await expect(attempt(0)).rejects.toThrow(message);
		await expect(attempt(-1)).rejects.toThrow(message);
		await expect(attempt(10.5)).rejects.toThrow("Valor inválido.");
	});

	it("does not accept material above the amount", async () => {
		const attempt = (materialCents: number) =>
			createAppointment(app.repos, context, appointment({ materialCents }));
		await expect(attempt(40_001)).rejects.toThrow(
			"O material a repassar não pode ser maior que o valor do atendimento.",
		);
		await expect(attempt(-1)).rejects.toThrow(
			"O material a repassar não pode ser negativo.",
		);
		await attempt(40_000);
	});

	it("answers invalid fields with a message in Portuguese", async () => {
		const attempt = (overrides: Partial<CreateAppointmentInput>) =>
			createAppointment(app.repos, context, appointment(overrides));
		await expect(attempt({ patientId: "" })).rejects.toThrow("Escolha o paciente.");
		await expect(attempt({ date: "2027-02-30" })).rejects.toThrow("Data inválida.");
		await expect(attempt({ commissionRateBps: 10_001 })).rejects.toThrow(
			"O percentual deve ficar entre 0% e 100%.",
		);
	});

	it("rejects inactive partner and procedure", async () => {
		await setPartnerActive(app.repos, context, { id: mine.partnerId, active: false });
		await setProcedureActive(app.repos, context, {
			id: mine.procedureId,
			active: false,
		});
		await expect(createAppointment(app.repos, context, appointment())).rejects.toThrow(
			"Esse parceiro está inativo.",
		);
		await expect(
			createAppointment(
				app.repos,
				context,
				appointment({ partnerId: null, procedureId: mine.procedureId }),
			),
		).rejects.toThrow("Esse procedimento está inativo.");
	});
});

describe("updateAppointment: frozen rates", () => {
	let appointmentId: string;

	/** The appointment as an edit form would send it back, plus the changes. */
	async function edit(changes: Partial<CreateAppointmentInput>): Promise<void> {
		const { version } = await stored(appointmentId);
		await updateAppointment(app.repos, context, {
			id: appointmentId,
			version,
			...appointment(changes),
		});
	}

	beforeEach(async () => {
		({ id: appointmentId } = await createAppointment(
			app.repos,
			context,
			appointment(),
		));
		// Settings change after the appointment exists.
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
			transferDueDay: 10,
		});
		context = await resolveClinicContext(app.repos, {
			clinicSlug: "exemplo",
			userId: "user-1",
			now: TEST_NOW,
		});
	});

	it("keeps tax and commission rates when other fields change", async () => {
		await edit({ amountCents: 50_000, date: "2027-03-12", notes: "Ajuste" });
		expect(await stored(appointmentId)).toMatchObject({
			amountCents: 50_000,
			date: "2027-03-12",
			notes: "Ajuste",
			taxRateBps: 600,
			commissionRateBps: 4000,
		});
	});

	it("uses the frozen tax rate when the invoice flag is toggled", async () => {
		await edit({ hasInvoice: false });
		expect(await stored(appointmentId)).toMatchObject({
			hasInvoice: false,
			taxRateBps: 600,
		});
		await edit({ hasInvoice: true });
		const detail = await getAppointment(app.repos, context, { id: appointmentId });
		expect(detail.appointment.taxRateBps).toBe(600);
		expect(detail.forecast.taxCents).toBe(2400);
	});

	it("re-freezes the current rate of a different partner", async () => {
		const second = await createPartner(app.repos, context, {
			name: "Parceira C",
			commissionRateBps: 3000,
		});
		await edit({ partnerId: second.id });
		expect(await stored(appointmentId)).toMatchObject({
			partnerId: second.id,
			commissionRateBps: 3000,
		});
		// Back to the first partner: its rate today, not the one frozen before.
		await edit({ partnerId: mine.partnerId });
		expect((await stored(appointmentId)).commissionRateBps).toBe(5000);
	});

	it("drops the commission when the partner is removed", async () => {
		await edit({ partnerId: null });
		expect(await stored(appointmentId)).toMatchObject({
			partnerId: null,
			commissionRateBps: 0,
		});
		await expect(edit({ partnerId: null, commissionRateBps: 1000 })).rejects.toThrow(
			"Comissão informada sem parceiro.",
		);
	});

	it("accepts a commission typed for this appointment", async () => {
		await edit({ commissionRateBps: 3550 });
		expect((await stored(appointmentId)).commissionRateBps).toBe(3550);
		// A later edit without a typed rate keeps what is stored.
		await edit({ notes: "Sem mexer na comissão" });
		expect((await stored(appointmentId)).commissionRateBps).toBe(3550);
	});

	it("keeps an inactive partner and procedure that were already on the appointment", async () => {
		await edit({ procedureId: mine.procedureId });
		await setPartnerActive(app.repos, context, { id: mine.partnerId, active: false });
		await setProcedureActive(app.repos, context, {
			id: mine.procedureId,
			active: false,
		});
		await edit({ procedureId: mine.procedureId, amountCents: 45_000 });
		expect(await stored(appointmentId)).toMatchObject({
			partnerId: mine.partnerId,
			procedureId: mine.procedureId,
			commissionRateBps: 4000,
			amountCents: 45_000,
		});
	});

	it("applies the same amount rules as a new appointment", async () => {
		await expect(edit({ amountCents: 0 })).rejects.toThrow(
			"O valor do atendimento deve ser maior que zero.",
		);
		await expect(edit({ materialCents: 40_001 })).rejects.toThrow(
			"O material a repassar não pode ser maior que o valor do atendimento.",
		);
	});
});

describe("listing", () => {
	let openId: string;
	let partialId: string;
	let paidId: string;

	beforeEach(async () => {
		({ id: openId } = await createAppointment(app.repos, context, appointment()));
		({ id: partialId } = await createAppointment(
			app.repos,
			context,
			appointment({ date: "2027-03-20", partnerId: null, amountCents: 30_000 }),
		));
		({ id: paidId } = await createAppointment(
			app.repos,
			context,
			appointment({
				date: "2027-03-05",
				partnerId: null,
				amountCents: 100_000,
			}),
		));
		await createAppointment(app.repos, context, appointment({ date: "2027-04-01" }));
		await registerReceipt(app.repos, context, {
			appointmentId: partialId,
			date: "2027-03-21",
			amountCents: 10_000,
		});
		// Received in another month: still counts for the appointment's balance.
		await registerReceipt(app.repos, context, {
			appointmentId: paidId,
			date: "2027-04-02",
			amountCents: 100_000,
		});
	});

	it("lists a month newest first with names, status and totals", async () => {
		const month = await listAppointments(app.repos, context, { month: "2027-03" });
		expect(month.appointments.map((appointment) => appointment.id)).toEqual([
			partialId,
			openId,
			paidId,
		]);
		expect(
			month.appointments.map((appointment) => appointment.settlement.status),
		).toEqual(["partial", "open", "paid"]);
		expect(month.appointments[1]).toMatchObject({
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

	it("filters by status and partner", async () => {
		const idsOf = async (filter: ListAppointmentsInput) => {
			const month = await listAppointments(app.repos, context, {
				month: "2027-03",
				...filter,
			});
			return month.appointments.map((appointment) => appointment.id);
		};
		expect(await idsOf({ status: "open" })).toEqual([openId]);
		expect(await idsOf({ status: "partial" })).toEqual([partialId]);
		expect(await idsOf({ status: "paid" })).toEqual([paidId]);
		expect(await idsOf({ partnerId: mine.partnerId })).toEqual([openId]);
		expect(await idsOf({ partnerId: mine.partnerId, status: "paid" })).toEqual([]);
	});

	it("defaults to the month of the context's today", async () => {
		expect(context.today).toBe("2027-03-15");
		const month = await listAppointments(app.repos, context);
		expect(month.month).toBe("2027-03");
		expect(month.appointments).toHaveLength(3);
	});

	it("lists appointments with a balance from any month, oldest first", async () => {
		const open = await listOpenAppointments(app.repos, context);
		expect(open.appointments.map((appointment) => appointment.date)).toEqual([
			"2027-03-10",
			"2027-03-20",
			"2027-04-01",
		]);
		expect(open.hasMore).toBe(false);
		const capped = await listOpenAppointments(app.repos, context, { limit: 2 });
		expect(capped.appointments).toHaveLength(2);
		expect(capped.hasMore).toBe(true);
	});

	it("searches open appointments by patient name, ignoring accents", async () => {
		const joana = await seedPatient(context, "Joana Sebastião");
		await createAppointment(app.repos, context, appointment({ patientId: joana }));
		const found = await listOpenAppointments(app.repos, context, {
			query: "SEBASTIAO",
		});
		expect(found.appointments.map((appointment) => appointment.patientName)).toEqual([
			"Joana Sebastião",
		]);
	});

	it("gives the history of a patient", async () => {
		const history = await listAppointmentsOf(app.repos, context, {
			patientId: mine.patientId,
		});
		expect(history.map((appointment) => appointment.date)).toEqual([
			"2027-04-01",
			"2027-03-20",
			"2027-03-10",
			"2027-03-05",
		]);
	});

	it("shows forecast, settlement and receipts in the detail", async () => {
		const detail = await getAppointment(app.repos, context, { id: partialId });
		expect(detail.appointment.settlement).toEqual({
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
			{ amountCents: 10_000, commissionCents: 0 },
		]);
	});
});

describe("deleteAppointment", () => {
	it("deletes an appointment without receipts", async () => {
		const { id } = await createAppointment(app.repos, context, appointment());
		await deleteAppointment(app.repos, context, { id });
		await expect(getAppointment(app.repos, context, { id })).rejects.toMatchObject({
			code: "not_found",
		});
	});

	it("refuses while the appointment has receipts", async () => {
		const { id } = await createAppointment(app.repos, context, appointment());
		const receipt = await registerReceipt(app.repos, context, {
			appointmentId: id,
			date: "2027-03-10",
			amountCents: 100,
		});
		await expect(deleteAppointment(app.repos, context, { id })).rejects.toThrow(
			"Este atendimento tem recebimentos.",
		);
		await deleteReceipt(app.repos, context, { id: receipt.id });
		await deleteAppointment(app.repos, context, { id });
	});

	it("refuses while a follow-up points to the appointment", async () => {
		const { id } = await createAppointment(app.repos, context, appointment());
		await app.seedFollowUp(context.clinic.id, {
			patientId: mine.patientId,
			appointmentId: id,
		});
		await expect(deleteAppointment(app.repos, context, { id })).rejects.toThrow(
			"Este atendimento tem retornos vinculados.",
		);
		expect(await stored(id)).toBeTruthy();
	});
});

describe("tenant isolation", () => {
	let appointmentId: string;

	beforeEach(async () => {
		({ id: appointmentId } = await createAppointment(
			app.repos,
			context,
			appointment(),
		));
	});

	it("does not let another clinic read an appointment", async () => {
		await expect(
			getAppointment(app.repos, other, { id: appointmentId }),
		).rejects.toMatchObject({
			code: "not_found",
		});
		const month = await listAppointments(app.repos, other, { month: "2027-03" });
		expect(month.appointments).toEqual([]);
		const byPartner = await listAppointments(app.repos, other, {
			month: "2027-03",
			partnerId: mine.partnerId,
		});
		expect(byPartner.appointments).toEqual([]);
		expect((await listOpenAppointments(app.repos, other)).appointments).toEqual([]);
		expect(
			await listAppointmentsOf(app.repos, other, { patientId: mine.patientId }),
		).toEqual([]);
	});

	it("does not let another clinic edit or delete an appointment", async () => {
		const foreignEdit: UpdateAppointmentInput = {
			id: appointmentId,
			version: 1,
			...appointment({ patientId: theirs.patientId, partnerId: null, amountCents: 1 }),
		};
		await expect(
			updateAppointment(app.repos, other, foreignEdit),
		).rejects.toMatchObject({
			code: "not_found",
		});
		await expect(
			deleteAppointment(app.repos, other, { id: appointmentId }),
		).rejects.toMatchObject({
			code: "not_found",
		});
		// The repository itself filters by clinic too.
		await app.repos.appointments.delete(other.clinic.id, appointmentId);
		expect(
			await app.repos.appointments.findById(other.clinic.id, appointmentId),
		).toBeNull();
		expect(
			await app.repos.appointments.findListItem(other.clinic.id, appointmentId),
		).toBeNull();
		expect(await stored(appointmentId)).toMatchObject({ amountCents: 40_000 });
	});

	it("refuses records of another clinic in a new appointment", async () => {
		const attempt = (overrides: Partial<CreateAppointmentInput>) =>
			createAppointment(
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
		const month = await listAppointments(app.repos, other, { month: "2027-03" });
		expect(month.appointments).toEqual([]);
	});

	it("refuses records of another clinic when editing", async () => {
		const edit = (overrides: Partial<CreateAppointmentInput>) =>
			updateAppointment(app.repos, context, {
				id: appointmentId,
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
		expect(await stored(appointmentId)).toMatchObject({
			patientId: mine.patientId,
			partnerId: mine.partnerId,
			procedureId: null,
		});
	});
});
