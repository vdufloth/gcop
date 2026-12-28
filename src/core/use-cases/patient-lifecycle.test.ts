import { beforeEach, describe, expect, it } from "vitest";
import {
	appointmentOf,
	type RevenueFixture,
	seedAppointment,
	seedPatient,
	seedRevenueFixture,
} from "../../test-support/revenue-fixtures.ts";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import {
	createAppointment,
	getAppointment,
	updateAppointment,
} from "./appointments.ts";
import type { ClinicContext } from "./context.ts";
import { createFollowUp, listPatientFollowUps } from "./follow-ups.ts";
import {
	createPatient,
	deletePatient,
	getPatient,
	searchPatients,
	setPatientActive,
	updatePatient,
} from "./patients.ts";

let app: TestApp;
let context: ClinicContext;
let other: ClinicContext;
let mine: RevenueFixture;

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	other = await app.seedClinic("outra", "user-2");
	mine = await seedRevenueFixture(app, context);
});

async function names(includeInactive = false): Promise<string[]> {
	const found = await searchPatients(app.repos, context, {
		query: "",
		includeInactive,
	});
	return found.patients.map((patient) => patient.name);
}

describe("renaming a patient", () => {
	it("warns when the new name is another patient's, and saves after confirmation", async () => {
		const id = await seedPatient(app, context, "Paciente Novo");
		const rename = { id, version: 1, name: "paciente  TESTE", guardians: [] };
		const warned = await updatePatient(app.repos, context, rename);
		expect(warned).toMatchObject({
			status: "duplicate",
			matches: [{ id: mine.patientId, name: "Paciente Teste" }],
		});
		expect((await getPatient(app.repos, context, { id })).name).toBe("Paciente Novo");

		const saved = await updatePatient(app.repos, context, {
			...rename,
			allowDuplicate: true,
		});
		expect(saved).toEqual({ status: "updated" });
		expect((await getPatient(app.repos, context, { id })).name).toBe("paciente  TESTE");
	});

	it("does not warn when the name stays, even with a homonym", async () => {
		const twin = await seedPatient(app, context, "Paciente Teste");
		const saved = await updatePatient(app.repos, context, {
			id: twin,
			version: 1,
			name: "Paciente Teste",
			guardians: [],
			notes: "Irmão do outro.",
		});
		expect(saved).toEqual({ status: "updated" });
	});

	it("does not warn about a homonym of another clinic", async () => {
		await seedPatient(app, other, "Paciente Raro");
		const id = await seedPatient(app, context, "Paciente Novo");
		const saved = await updatePatient(app.repos, context, {
			id,
			version: 1,
			name: "Paciente Raro",
			guardians: [],
		});
		expect(saved).toEqual({ status: "updated" });
	});
});

describe("deactivating and deleting a patient", () => {
	it("deletes a patient that nothing points to", async () => {
		const id = await seedPatient(app, context, "Cadastro Errado");
		expect((await getPatient(app.repos, context, { id })).deletable).toBe(true);
		await deletePatient(app.repos, context, { id });
		await expect(getPatient(app.repos, context, { id })).rejects.toMatchObject({
			code: "not_found",
		});
	});

	it("refuses to delete a patient with appointments or follow-ups", async () => {
		await seedAppointment(app, context, mine);
		const refusal =
			"Este paciente tem atendimentos, retornos, fichas de saúde, anotações clínicas ou odontograma. Desative-o em vez de excluir.";
		expect(
			(await getPatient(app.repos, context, { id: mine.patientId })).deletable,
		).toBe(false);
		await expect(
			deletePatient(app.repos, context, { id: mine.patientId }),
		).rejects.toThrow(refusal);

		const withFollowUp = await seedPatient(app, context, "Paciente Retorno");
		await app.seedFollowUp(context.clinic.id, {
			patientId: withFollowUp,
			appointmentId: null,
		});
		await expect(
			deletePatient(app.repos, context, { id: withFollowUp }),
		).rejects.toThrow(refusal);
	});

	it("hides an inactive patient from searches unless asked, and brings it back", async () => {
		await setPatientActive(app.repos, context, { id: mine.patientId, active: false });
		expect(await names()).toEqual([]);
		expect(await names(true)).toEqual(["Paciente Teste"]);
		await setPatientActive(app.repos, context, { id: mine.patientId, active: true });
		expect(await names()).toEqual(["Paciente Teste"]);
	});

	it("keeps the open follow-ups of a deactivated patient unless asked to close them", async () => {
		const open = { patientId: mine.patientId, appointmentId: null };
		await app.seedFollowUp(context.clinic.id, open);
		await app.seedFollowUp(context.clinic.id, { ...open, status: "scheduled" });
		await app.seedFollowUp(context.clinic.id, { ...open, status: "attended" });
		const statuses = async () =>
			(await listPatientFollowUps(app.repos, context, { patientId: mine.patientId }))
				.map((followUp) => followUp.status)
				.sort();
		const deactivate = (closeFollowUps?: boolean) =>
			setPatientActive(app.repos, context, {
				id: mine.patientId,
				active: false,
				closeFollowUps,
			});
		expect(
			(await getPatient(app.repos, context, { id: mine.patientId })).openFollowUps,
		).toBe(2);

		expect(await deactivate()).toEqual({ closedFollowUps: 0 });
		expect(await statuses()).toEqual(["attended", "scheduled", "unscheduled"]);

		await setPatientActive(app.repos, context, { id: mine.patientId, active: true });
		expect(await deactivate(true)).toEqual({ closedFollowUps: 2 });
		expect(await statuses()).toEqual(["attended", "dropped", "dropped"]);
		expect(
			(await getPatient(app.repos, context, { id: mine.patientId })).openFollowUps,
		).toBe(0);
	});

	it("closes only the follow-ups of that patient, in that clinic, at their next version", async () => {
		const someoneElse = await seedPatient(app, context, "Paciente Dois");
		const kept = await app.seedFollowUp(context.clinic.id, {
			patientId: someoneElse,
			appointmentId: null,
		});
		const closed = await app.seedFollowUp(context.clinic.id, {
			patientId: mine.patientId,
			appointmentId: null,
		});
		await setPatientActive(app.repos, context, {
			id: mine.patientId,
			active: false,
			closeFollowUps: true,
		});
		const find = (id: string) => app.repos.followUps.findById(context.clinic.id, id);
		expect(await find(kept)).toMatchObject({ status: "unscheduled", version: 1 });
		expect(await find(closed)).toMatchObject({
			status: "dropped",
			closedOn: context.today,
			version: 2,
		});
	});

	it("refuses an inactive patient on a new appointment but keeps old appointments editable", async () => {
		const id = await seedAppointment(app, context, mine);
		await setPatientActive(app.repos, context, { id: mine.patientId, active: false });
		await expect(
			createAppointment(app.repos, context, appointmentOf(mine)),
		).rejects.toThrow("Esse paciente está inativo.");
		await updateAppointment(app.repos, context, {
			id,
			version: 1,
			...appointmentOf(mine, { amountCents: 45_000 }),
		});
		expect(
			(await getAppointment(app.repos, context, { id })).appointment.amountCents,
		).toBe(45_000);
	});

	it("does not let another clinic deactivate or delete a patient", async () => {
		const id = mine.patientId;
		await expect(
			setPatientActive(app.repos, other, { id, active: false }),
		).rejects.toMatchObject({ code: "not_found" });
		await expect(deletePatient(app.repos, other, { id })).rejects.toMatchObject({
			code: "not_found",
		});
		await app.repos.patients.delete(other.clinic.id, id);
		expect((await getPatient(app.repos, context, { id })).active).toBe(true);
	});
});

describe("createPatient", () => {
	it("answers the stored patient, for the caller to use without another read", async () => {
		const created = await createPatient(app.repos, context, {
			name: "  Paciente Novo ",
			guardianName: "Responsável Teste",
		});
		expect(created).toMatchObject({
			status: "created",
			patient: {
				name: "Paciente Novo",
				guardianName: "Responsável Teste",
				birthDate: null,
				active: true,
				version: 1,
			},
		});
	});
});

describe("the registry list's activity columns", () => {
	async function listed(name: string) {
		const found = await searchPatients(app.repos, context, { query: name });
		return found.patients.find((patient) => patient.name === name);
	}

	it("shows the latest appointment up to today and the earliest open follow-up", async () => {
		await seedAppointment(app, context, mine, { date: "2027-01-20" });
		await seedAppointment(app, context, mine, { date: "2027-03-10" });
		// Dated after today: not "the last visit" yet.
		await seedAppointment(app, context, mine, { date: "2027-04-02" });
		await createFollowUp(app.repos, context, {
			patientId: mine.patientId,
			dueDate: "2027-09-10",
		});
		await createFollowUp(app.repos, context, {
			patientId: mine.patientId,
			dueDate: "2027-03-12",
		});
		await createFollowUp(app.repos, context, { patientId: mine.patientId });
		expect(await listed("Paciente Teste")).toMatchObject({
			lastAppointment: "2027-03-10",
			nextFollowUp: { dueDate: "2027-03-12", urgency: "overdue", daysRemaining: -3 },
		});
	});

	it("leaves closed follow-ups out and says when the open ones have no date", async () => {
		const id = await seedPatient(app, context, "Paciente Sem Data");
		const closed = await createFollowUp(app.repos, context, {
			patientId: id,
			dueDate: "2027-03-01",
		});
		await app.repos.followUps.update(
			context.clinic.id,
			closed.id,
			{
				dueDate: "2027-03-01",
				status: "attended",
				closedOn: "2027-03-01",
				notes: null,
			},
			1,
		);
		expect(await listed("Paciente Sem Data")).toMatchObject({
			lastAppointment: null,
			nextFollowUp: null,
		});
		await createFollowUp(app.repos, context, { patientId: id });
		expect((await listed("Paciente Sem Data"))?.nextFollowUp).toEqual({
			dueDate: null,
			urgency: "undated",
			daysRemaining: null,
		});
	});

	it("never reads another clinic's appointments or follow-ups", async () => {
		const theirs = await seedRevenueFixture(app, other);
		await seedAppointment(app, other, theirs, { date: "2027-03-01" });
		await createFollowUp(app.repos, other, {
			patientId: theirs.patientId,
			dueDate: "2027-03-20",
		});
		const [visits, nextDue] = await Promise.all([
			app.repos.appointments.lastAppointments(
				context.clinic.id,
				[theirs.patientId],
				"2027-03-15",
			),
			app.repos.followUps.nextDueOf(
				context.clinic.id,
				[theirs.patientId],
				["unscheduled", "scheduled"],
			),
		]);
		expect(visits).toEqual([]);
		expect(nextDue).toEqual([]);
	});
});
