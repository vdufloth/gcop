import { beforeEach, describe, expect, it } from "vitest";
import {
	type RevenueFixture,
	seedAppointment,
	seedPatient,
	seedRevenueFixture,
} from "../../test-support/revenue-fixtures.ts";
import { createTestApp, TEST_NOW, type TestApp } from "../../test-support/test-app.ts";
import { newId } from "../domain/id.ts";
import { deleteAppointment, getAppointment } from "./appointments.ts";
import { type ClinicContext, resolveClinicContext } from "./context.ts";
import {
	type CreateFollowUpInput,
	countOverdueFollowUps,
	createFollowUp,
	deleteFollowUp,
	followUpAlerts,
	listAppointmentFollowUps,
	listFollowUps,
	listPatientFollowUps,
	updateFollowUp,
} from "./follow-ups.ts";
import { deletePatient, setPatientActive, updatePatient } from "./patients.ts";

/** Today in every test: 15/03/2027; the alert window is the default 15 days. */
let app: TestApp;
let context: ClinicContext;
let other: ClinicContext;
let mine: RevenueFixture;
let theirs: RevenueFixture;

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	other = await app.seedClinic("outra", "user-2");
	mine = await seedRevenueFixture(app, context);
	theirs = await seedRevenueFixture(app, other);
});

async function plan(input: Partial<CreateFollowUpInput> = {}): Promise<string> {
	const { id } = await createFollowUp(app.repos, context, {
		patientId: mine.patientId,
		...input,
	});
	return id;
}

async function stored(id: string) {
	return app.repos.followUps.findById(context.clinic.id, id);
}

describe("createFollowUp", () => {
	it("plans a return for a patient, unscheduled and without a date by default", async () => {
		const id = await plan({ notes: "  Reavaliar selante  " });
		expect(await stored(id)).toEqual({
			id,
			patientId: mine.patientId,
			appointmentId: null,
			dueDate: null,
			status: "unscheduled",
			notes: "Reavaliar selante",
			version: 1,
		});
	});

	it("takes the patient from the origin appointment", async () => {
		const appointmentId = await seedAppointment(app, context, mine);
		const { id } = await createFollowUp(app.repos, context, {
			appointmentId,
			dueDate: "2027-09-10",
			status: "scheduled",
		});
		expect(await stored(id)).toMatchObject({
			patientId: mine.patientId,
			appointmentId,
			dueDate: "2027-09-10",
			status: "scheduled",
		});
	});

	it("refuses an origin appointment of another patient", async () => {
		const appointmentId = await seedAppointment(app, context, mine);
		const someoneElse = await seedPatient(app, context, "Paciente Dois");
		await expect(
			createFollowUp(app.repos, context, { appointmentId, patientId: someoneElse }),
		).rejects.toThrow("O atendimento é de outro paciente.");
	});

	it("refuses the old name of the appointment instead of losing the link", async () => {
		const appointmentId = await seedAppointment(app, context, mine);
		const old = { patientId: mine.patientId, entryId: appointmentId };
		await expect(
			createFollowUp(app.repos, context, old as unknown as { patientId: string }),
		).rejects.toThrow("Recarregue a página");
	});

	it("needs a patient or an appointment", async () => {
		await expect(createFollowUp(app.repos, context, {})).rejects.toThrow(
			"Escolha o paciente.",
		);
	});

	it("refuses an inactive patient", async () => {
		await setPatientActive(app.repos, context, { id: mine.patientId, active: false });
		await expect(plan()).rejects.toThrow("Este paciente está inativo.");
		const appointmentId = await seedAppointmentOfInactive();
		await expect(createFollowUp(app.repos, context, { appointmentId })).rejects.toThrow(
			"Este paciente está inativo.",
		);
	});

	/** An appointment made while the patient was active, who is inactive again after. */
	async function seedAppointmentOfInactive(): Promise<string> {
		await setPatientActive(app.repos, context, { id: mine.patientId, active: true });
		const appointmentId = await seedAppointment(app, context, mine);
		await setPatientActive(app.repos, context, { id: mine.patientId, active: false });
		return appointmentId;
	}

	it("refuses 'scheduled' without a date, a new follow-up already closed and bad dates", async () => {
		await expect(plan({ status: "scheduled" })).rejects.toThrow(
			"Informe a data para marcar o retorno como agendado.",
		);
		await expect(
			plan({ status: "attended" as CreateFollowUpInput["status"] }),
		).rejects.toThrow("Situação inválida.");
		await expect(plan({ dueDate: "2027-02-30" })).rejects.toThrow("Data inválida.");
		await expect(plan({ dueDate: "1999-12-31" })).rejects.toThrow(
			"A data deve ficar entre",
		);
		await expect(plan({ dueDate: "2032-03-16" })).rejects.toThrow(
			"A data deve ficar entre",
		);
	});

	it("reads an empty date as no date", async () => {
		const id = await plan({ dueDate: "" });
		expect((await stored(id))?.dueDate).toBeNull();
	});

	it("writes once when the same id is sent twice", async () => {
		const id = newId();
		const first = await plan({ id, dueDate: "2027-04-01" });
		const second = await plan({ id, dueDate: "2027-05-01" });
		expect(second).toBe(first);
		expect((await stored(id))?.dueDate).toBe("2027-04-01");
		expect(await app.repos.followUps.count(context.clinic.id, {})).toBe(1);
	});
});

describe("updateFollowUp", () => {
	it("changes date, status and notes and moves the version on", async () => {
		const id = await plan();
		await updateFollowUp(app.repos, context, {
			id,
			version: 1,
			dueDate: "2027-04-20",
			status: "scheduled",
			notes: "Confirmado com a responsável",
		});
		expect(await stored(id)).toMatchObject({
			dueDate: "2027-04-20",
			status: "scheduled",
			notes: "Confirmado com a responsável",
			version: 2,
			patientId: mine.patientId,
		});
	});

	it("refuses an edit made over an old version", async () => {
		const id = await plan();
		const edit = { id, version: 1, dueDate: null, notes: null };
		await updateFollowUp(app.repos, context, { ...edit, status: "dropped" });
		await expect(
			updateFollowUp(app.repos, context, { ...edit, status: "attended" }),
		).rejects.toMatchObject({ code: "conflict" });
		expect((await stored(id))?.status).toBe("dropped");
	});

	it("refuses 'scheduled' without a date and an unknown status", async () => {
		const id = await plan();
		const edit = { id, version: 1, dueDate: null, notes: null };
		await expect(
			updateFollowUp(app.repos, context, { ...edit, status: "scheduled" }),
		).rejects.toThrow("Informe a data para marcar o retorno como agendado.");
		await expect(
			updateFollowUp(app.repos, context, { ...edit, status: "done" }),
		).rejects.toThrow("Situação inválida.");
	});

	it("checks a new date but keeps one that was already there", async () => {
		const id = await plan({ dueDate: "2027-04-01" });
		const edit = { id, version: 1, status: "unscheduled", notes: null };
		await expect(
			updateFollowUp(app.repos, context, { ...edit, dueDate: "1990-01-01" }),
		).rejects.toThrow("A data deve ficar entre");
		// Seen six years later the stored date is out of range, yet closing still works.
		const later = await resolveClinicContext(app.repos, {
			clinicSlug: "exemplo",
			userId: "user-1",
			now: new Date("2040-01-10T15:00:00Z"),
		});
		await updateFollowUp(app.repos, later, {
			...edit,
			dueDate: "2027-04-01",
			status: "dropped",
		});
		expect((await stored(id))?.status).toBe("dropped");
	});

	it("still closes the follow-up of a patient deactivated meanwhile", async () => {
		const id = await plan();
		await setPatientActive(app.repos, context, { id: mine.patientId, active: false });
		await updateFollowUp(app.repos, context, {
			id,
			version: 1,
			dueDate: null,
			status: "dropped",
			notes: null,
		});
		expect((await stored(id))?.status).toBe("dropped");
	});
});

describe("deleteFollowUp", () => {
	it("removes it, and frees the appointment and the patient to be deleted", async () => {
		const patientId = await seedPatient(app, context, "Paciente Dois");
		const appointmentId = await seedAppointment(app, context, mine, { patientId });
		const { id } = await createFollowUp(app.repos, context, { appointmentId });
		await expect(
			deleteAppointment(app.repos, context, { id: appointmentId }),
		).rejects.toThrow("Este atendimento tem retornos vinculados.");
		const detail = await getAppointment(app.repos, context, { id: appointmentId });
		expect(detail.followUps.map((followUp) => followUp.id)).toEqual([id]);

		await deleteFollowUp(app.repos, context, { id });
		expect(await stored(id)).toBeNull();
		await deleteAppointment(app.repos, context, { id: appointmentId });
		await deletePatient(app.repos, context, { id: patientId });
	});

	it("answers not found for one that does not exist", async () => {
		await expect(
			deleteFollowUp(app.repos, context, { id: newId() }),
		).rejects.toMatchObject({ code: "not_found" });
	});
});

describe("listFollowUps", () => {
	/** 2 overdue, 2 upcoming, 1 undated, 1 later, 2 done. */
	async function seedBoard(): Promise<void> {
		await plan({ dueDate: "2027-03-14" });
		await plan({ dueDate: "2027-01-10", status: "scheduled" });
		await plan({ dueDate: "2027-03-30" });
		await plan({ dueDate: "2027-03-15", status: "scheduled" });
		await plan({ dueDate: "2027-03-31" });
		await plan();
		for (const status of ["attended", "dropped"]) {
			const id = await plan({ dueDate: "2027-01-05" });
			await updateFollowUp(app.repos, context, {
				id,
				version: 1,
				dueDate: "2027-01-05",
				status,
				notes: null,
			});
		}
	}

	it("splits the follow-ups into the tabs, with counts and day counts", async () => {
		await seedBoard();
		const board = await listFollowUps(app.repos, context);
		expect(board.today).toBe("2027-03-15");
		expect(board.alertDays).toBe(15);
		expect(board.counts).toEqual({
			overdue: 2,
			upcoming: 2,
			undated: 1,
			later: 1,
			done: 2,
		});
		expect(board.overdue.map((item) => [item.dueDate, item.daysRemaining])).toEqual([
			["2027-01-10", -64],
			["2027-03-14", -1],
		]);
		expect(board.upcoming.map((item) => [item.dueDate, item.daysRemaining])).toEqual([
			["2027-03-15", 0],
			["2027-03-30", 15],
		]);
		expect(board.later.map((item) => item.daysRemaining)).toEqual([16]);
		expect(board.undated.map((item) => item.daysRemaining)).toEqual([null]);
		// Closed ones leave the day count, even with a date in the past.
		expect(board.done.map((item) => [item.urgency, item.daysRemaining])).toEqual([
			["done", null],
			["done", null],
		]);
		expect(board.done.map((item) => item.status).sort()).toEqual([
			"attended",
			"dropped",
		]);
	});

	it("follows the clinic's alert window", async () => {
		await seedBoard();
		const wider = {
			...context,
			clinic: { ...context.clinic, followUpAlertDays: 16 },
		};
		const board = await listFollowUps(app.repos, wider);
		expect(board.counts).toMatchObject({ upcoming: 3, later: 0 });
	});

	it("counts the overdue ones in the database the same way", async () => {
		await seedBoard();
		const board = await listFollowUps(app.repos, context);
		expect(await countOverdueFollowUps(app.repos, context)).toBe(board.counts.overdue);
		expect(await countOverdueFollowUps(app.repos, other)).toBe(0);
	});

	it("shows the patient, the guardian's WhatsApp and the origin appointment", async () => {
		await updatePatient(app.repos, context, {
			id: mine.patientId,
			version: 1,
			name: "Paciente Teste",
			guardians: [
				{
					relationship: "mother",
					name: "Responsável Teste",
					phone: "(11) 98765-4321",
				},
			],
			allowDuplicate: true,
		});
		const appointmentId = await seedAppointment(app, context, mine, {
			notes: "Aplicação de flúor",
		});
		await createFollowUp(app.repos, context, { appointmentId, dueDate: "2027-03-20" });
		await plan({ dueDate: "2027-03-21" });
		const [fromAppointment, direct] = (await listFollowUps(app.repos, context))
			.upcoming;
		expect(fromAppointment).toMatchObject({
			patientName: "Paciente Teste",
			guardianName: "Responsável Teste",
			whatsAppUrl: "https://wa.me/5511987654321",
			origin: { date: "2027-03-10", procedureName: null, notes: "Aplicação de flúor" },
		});
		expect(direct?.origin).toBeNull();
	});

	it("gives the home screen the counts and the first five of each list", async () => {
		await seedBoard();
		for (let day = 1; day <= 5; day++) await plan({ dueDate: `2027-02-0${day}` });
		const alerts = await followUpAlerts(app.repos, context);
		expect(alerts.overdueCount).toBe(7);
		expect(alerts.upcomingCount).toBe(2);
		expect(alerts.overdue.map((item) => item.dueDate)).toEqual([
			"2027-01-10",
			"2027-02-01",
			"2027-02-02",
			"2027-02-03",
			"2027-02-04",
		]);
		expect(alerts.upcoming).toHaveLength(2);
		// The same items, in the same order, as the tabs of the follow-up screen.
		const board = await listFollowUps(app.repos, context);
		expect(alerts.overdue).toEqual(board.overdue.slice(0, 5));
		expect(alerts.upcoming).toEqual(board.upcoming);
		expect(alerts.overdueCount).toBe(board.counts.overdue);
		expect(alerts.upcomingCount).toBe(board.counts.upcoming);
	});

	it("counts today and the last day of the alert window as upcoming", async () => {
		// TEST_NOW is 15/03/2027 and the window is 15 days: up to 30/03.
		for (const dueDate of ["2027-03-14", "2027-03-15", "2027-03-30", "2027-03-31"]) {
			await plan({ dueDate });
		}
		const alerts = await followUpAlerts(app.repos, context);
		expect(alerts.overdue.map((item) => item.dueDate)).toEqual(["2027-03-14"]);
		expect(alerts.upcoming.map((item) => item.dueDate)).toEqual([
			"2027-03-15",
			"2027-03-30",
		]);
	});

	it("tells homonyms apart and flags an inactive patient", async () => {
		await plan({ dueDate: "2027-04-01" });
		const twin = await seedPatient(app, context, "Paciente Teste");
		await updatePatient(app.repos, context, {
			id: twin,
			version: 1,
			name: "Paciente Teste",
			birthDate: "2020-05-17",
			guardians: [],
			allowDuplicate: true,
		});
		await plan({ patientId: twin, dueDate: "2027-04-02" });
		await setPatientActive(app.repos, context, { id: twin, active: false });

		const { later } = await listFollowUps(app.repos, context);

		expect(
			later.map((item) => [item.patientName, item.patientHint, item.patientActive]),
		).toEqual([
			["Paciente Teste", null, true],
			["Paciente Teste", "Nasc. 17/05/2020", false],
		]);
	});

	it("lists the follow-ups of a patient and of an appointment, newest first", async () => {
		const appointmentId = await seedAppointment(app, context, mine);
		const first = await plan({ dueDate: "2027-04-01" });
		const { id: second } = await createFollowUp(app.repos, context, { appointmentId });
		const someoneElse = await seedPatient(app, context, "Paciente Dois");
		await plan({ patientId: someoneElse });

		const ofPatient = await listPatientFollowUps(app.repos, context, {
			patientId: mine.patientId,
		});
		expect(ofPatient.map((item) => item.id).sort()).toEqual([first, second].sort());
		const ofAppointment = await listAppointmentFollowUps(app.repos, context, {
			appointmentId,
		});
		expect(ofAppointment.map((item) => item.id)).toEqual([second]);
	});
});

describe("tenant isolation", () => {
	let id: string;
	let appointmentId: string;

	beforeEach(async () => {
		appointmentId = await seedAppointment(app, context, mine);
		({ id } = await createFollowUp(app.repos, context, {
			appointmentId,
			dueDate: "2027-03-01",
		}));
	});

	it("does not show another clinic's follow-ups", async () => {
		const board = await listFollowUps(app.repos, other);
		expect(Object.values(board.counts)).toEqual([0, 0, 0, 0, 0]);
		expect((await followUpAlerts(app.repos, other)).overdueCount).toBe(0);
		await expect(
			listPatientFollowUps(app.repos, other, { patientId: mine.patientId }),
		).rejects.toMatchObject({ code: "not_found" });
		await expect(
			listAppointmentFollowUps(app.repos, other, { appointmentId }),
		).rejects.toMatchObject({ code: "not_found" });
	});

	it("does not let another clinic edit or delete a follow-up", async () => {
		await expect(
			updateFollowUp(app.repos, other, {
				id,
				version: 1,
				dueDate: null,
				status: "dropped",
				notes: null,
			}),
		).rejects.toMatchObject({ code: "not_found" });
		await expect(deleteFollowUp(app.repos, other, { id })).rejects.toMatchObject({
			code: "not_found",
		});
		expect(await stored(id)).toMatchObject({ status: "unscheduled", version: 1 });
	});

	it("refuses a patient or an appointment of another clinic", async () => {
		await expect(
			createFollowUp(app.repos, other, { patientId: mine.patientId }),
		).rejects.toThrow("Paciente não encontrado.");
		await expect(createFollowUp(app.repos, other, { appointmentId })).rejects.toThrow(
			"Atendimento não encontrado.",
		);
		expect(await app.repos.followUps.count(other.clinic.id, {})).toBe(0);
	});

	it("refuses an id already used by another clinic, writing nothing", async () => {
		await expect(
			createFollowUp(app.repos, other, { id, patientId: theirs.patientId }),
		).rejects.toThrow("Este retorno já foi gravado.");
		expect(await app.repos.followUps.count(other.clinic.id, {})).toBe(0);
		expect((await stored(id))?.patientId).toBe(mine.patientId);
	});

	it("is refused by the database when a row points across clinics", async () => {
		await expect(
			app.repos.followUps.insert(other.clinic.id, {
				id: newId(),
				patientId: mine.patientId,
				appointmentId: null,
				dueDate: null,
				status: "unscheduled",
				notes: null,
			}),
		).rejects.toThrow();
	});
});

describe("the clock", () => {
	it("turns an upcoming follow-up overdue the day after it was due", async () => {
		await plan({ dueDate: "2027-03-15" });
		const tomorrow = await resolveClinicContext(app.repos, {
			clinicSlug: "exemplo",
			userId: "user-1",
			now: new Date(TEST_NOW.getTime() + 86_400_000),
		});
		expect((await listFollowUps(app.repos, context)).counts.overdue).toBe(0);
		const board = await listFollowUps(app.repos, tomorrow);
		expect(board.counts).toMatchObject({ overdue: 1, upcoming: 0 });
		expect(board.overdue[0]?.daysRemaining).toBe(-1);
	});
});
