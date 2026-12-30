import { beforeEach, describe, expect, it } from "vitest";
import {
	type RevenueFixture,
	seedAppointment,
	seedPatient,
	seedRevenueFixture,
} from "../../test-support/revenue-fixtures.ts";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import { addDays } from "../domain/dates.ts";
import type { ClinicContext } from "./context.ts";
import { createFollowUp, listFollowUps } from "./follow-ups.ts";
import {
	getHomeMonth,
	getHomeOverview,
	HOME_LIST_SHOWN,
	listUpcomingVisits,
} from "./home.ts";
import { createOtherRevenue } from "./other-revenues.ts";
import { createPatient, setPatientActive } from "./patients.ts";
import { registerReceipt } from "./receipts.ts";
import { getMonthlySummary } from "./summaries.ts";

/** Today in every test: 15/03/2027; the alert window is the default 15 days. */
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

const home = (clinic = context) => getHomeOverview(app.repos, clinic);
const withAlert = (followUpAlertDays: number): ClinicContext => ({
	...context,
	clinic: { ...context.clinic, followUpAlertDays },
});

async function plan(dueDate: string | null, input: Record<string, unknown> = {}) {
	return createFollowUp(app.repos, context, {
		patientId: mine.patientId,
		dueDate,
		...input,
	});
}

function expectRevenue(expectedDate: string, amountCents: number) {
	return createOtherRevenue(app.repos, context, {
		payerId: mine.payerId,
		expectedDate,
		amountCents,
		hasInvoice: false,
	});
}

describe("a clinic without data", () => {
	it("has zeros everywhere and is new", async () => {
		expect(await home(other)).toEqual({
			today: "2027-03-15",
			month: { month: "2027-03", netProfitCents: 0, appointmentCount: 0 },
			upcoming: { alertDays: 15, count: 0, todayCount: 0, visits: [] },
			charges: { count: 0, totalCents: 0, overdueCount: 0, items: [] },
			isNew: true,
		});
	});

	it("stops being new with the first appointment, follow-up or charge", async () => {
		await plan("2027-03-20");
		expect((await home()).isNew).toBe(false);
		// An appointment of long ago, paid: nothing of it shows on the home.
		const theirs = await seedRevenueFixture(app, other);
		const appointmentId = await seedAppointment(app, other, theirs, {
			date: "2025-01-10",
			amountCents: 10_000,
		});
		await registerReceipt(app.repos, other, {
			appointmentId,
			date: "2025-01-10",
			amountCents: 10_000,
		});
		const theirHome = await home(other);
		expect(theirHome.charges.count + theirHome.upcoming.count).toBe(0);
		expect(theirHome.isNew).toBe(false);
	});
});

describe("a clinic with nothing on the home that is not new", () => {
	it("has only an overdue or an undated follow-up", async () => {
		await plan("2027-03-14");
		expect(await home()).toMatchObject({ upcoming: { count: 0 }, isNew: false });
		const theirs = await seedRevenueFixture(app, other);
		await createFollowUp(app.repos, other, { patientId: theirs.patientId });
		expect(await home(other)).toMatchObject({ upcoming: { count: 0 }, isNew: false });
	});

	it("has only other revenue already received", async () => {
		await createOtherRevenue(app.repos, context, {
			payerId: mine.payerId,
			date: "2027-03-10",
			amountCents: 25_000,
			hasInvoice: false,
		});
		expect(await home()).toMatchObject({ charges: { count: 0 }, isNew: false });
		// Registrations alone, and another clinic's records, do not start a clinic.
		await seedRevenueFixture(app, other);
		expect((await home(other)).isNew).toBe(true);
	});
});

describe("the month", () => {
	it("shows the Resumo's own figures", async () => {
		const appointmentId = await seedAppointment(app, context, mine);
		await registerReceipt(app.repos, context, {
			appointmentId,
			date: "2027-03-11",
			amountCents: 10_000,
		});
		const summary = await getMonthlySummary(app.repos, context);
		expect((await home()).month).toEqual({
			month: "2027-03",
			netProfitCents: summary.netProfitCents,
			appointmentCount: 1,
		});
		expect(summary.netProfitCents).toBe(6000);
	});

	it("reads another month as its Resumo does, and the current one by default", async () => {
		const appointmentId = await seedAppointment(app, context, mine, {
			date: "2026-12-10",
		});
		await registerReceipt(app.repos, context, {
			appointmentId,
			date: "2026-12-11",
			amountCents: 10_000,
		});
		const input = { month: "2026-12" };
		const summary = await getMonthlySummary(app.repos, context, input);
		expect(summary.netProfitCents).toBe(6000);
		expect(await getHomeMonth(app.repos, context, input)).toEqual({
			month: "2026-12",
			netProfitCents: 6000,
			appointmentCount: 1,
		});
		expect(await getHomeMonth(app.repos, context)).toEqual((await home()).month);
		expect(await getHomeMonth(app.repos, other, input)).toEqual({
			month: "2026-12",
			netProfitCents: 0,
			appointmentCount: 0,
		});
	});

	it.each(["2026-13", "1999-12", "", 12])("refuses the month %j", async (month) => {
		await expect(getHomeMonth(app.repos, context, { month })).rejects.toThrow();
	});
});

describe("upcoming visits", () => {
	it("takes follow-ups from today and appointments from tomorrow, to the last alert day", async () => {
		for (const date of ["2027-03-14", "2027-03-15", "2027-03-30", "2027-03-31"]) {
			await plan(date);
		}
		await plan(null);
		const patientId = await seedPatient(app, context, "Paciente Dois");
		for (const date of ["2027-03-15", "2027-03-16", "2027-03-30", "2027-03-31"]) {
			await seedAppointment(app, context, mine, { date, patientId });
		}
		const { visits, alertDays, today } = await listUpcomingVisits(app.repos, context);
		expect([alertDays, today]).toEqual([15, "2027-03-15"]);
		expect(visits.map((visit) => [visit.date, visit.of])).toEqual([
			["2027-03-15", "followUp"],
			["2027-03-16", "appointment"],
			["2027-03-30", "appointment"],
			["2027-03-30", "followUp"],
		]);
		const { upcoming } = await home();
		expect(upcoming).toEqual({ alertDays: 15, count: 4, todayCount: 1, visits });
	});

	it("tells which follow-ups are of today, the ones of its own list", async () => {
		await plan("2027-03-15");
		// The same patient twice today is one visit.
		await plan("2027-03-15");
		await plan("2027-03-16");
		const { visits, dueToday } = await listUpcomingVisits(app.repos, context);
		expect(visits).toHaveLength(2);
		expect(dueToday).toHaveLength(1);
		expect(dueToday[0]).toMatchObject({ id: visits[0]?.id, version: 1 });
	});

	it("offers today's follow-up also to who has an appointment of today", async () => {
		await seedAppointment(app, context, mine, { date: "2027-03-15" });
		const { id } = await plan("2027-03-15");
		const { visits, dueToday } = await listUpcomingVisits(app.repos, context);
		// Today's appointments are being recorded, not awaited: none takes its row.
		expect(visits).toMatchObject([{ of: "followUp", id }]);
		expect(dueToday).toMatchObject([{ id }]);
	});

	it("tells homonyms apart, also in appointments and in charges", async () => {
		const twin = await createPatient(app.repos, context, {
			name: "paciente teste",
			birthDate: "2020-05-17",
			allowDuplicate: true,
		});
		if (twin.status !== "created") throw new Error("The patient was not created");
		await seedAppointment(app, context, mine, { date: "2027-03-20" });
		await seedAppointment(app, context, mine, {
			date: "2027-03-21",
			patientId: twin.id,
		});
		const { upcoming, charges } = await home();
		expect(upcoming.visits.map((visit) => visit.patientHint)).toEqual([
			null,
			"Nasc. 17/05/2020",
		]);
		expect(
			charges.items.map((item) => item.of === "appointment" && item.patientHint),
		).toEqual([null, "Nasc. 17/05/2020"]);
	});

	it("agrees with the 'Próximos' tab when there are only follow-ups", async () => {
		await plan("2027-03-15");
		await plan("2027-03-30", { status: "scheduled" });
		await plan("2027-03-31");
		const board = await listFollowUps(app.repos, context);
		const { visits } = await listUpcomingVisits(app.repos, context);
		expect(visits.map((visit) => visit.id)).toEqual(
			board.upcoming.map((followUp) => followUp.id),
		);
	});

	it("follows the clinic's alert window", async () => {
		await plan("2027-03-15");
		await seedAppointment(app, context, mine, { date: "2027-03-16" });
		const datesWith = async (days: number) =>
			(await listUpcomingVisits(app.repos, withAlert(days))).visits.map(
				(visit) => visit.date,
			);
		expect(await datesWith(0)).toEqual(["2027-03-15"]);
		expect(await datesWith(1)).toEqual(["2027-03-15", "2027-03-16"]);
	});

	it("counts a follow-up and an appointment of the same day once", async () => {
		await plan("2027-03-20");
		const id = await seedAppointment(app, context, mine, { date: "2027-03-20" });
		const { upcoming } = await home();
		expect(upcoming.count).toBe(1);
		expect(upcoming.visits[0]).toMatchObject({ of: "appointment", id });
	});

	it("keeps the guardian's contact when the appointment stands for the follow-up", async () => {
		const created = await createPatient(app.repos, context, {
			name: "Paciente Contato",
			guardianName: "Responsável Teste",
			guardianPhone: "11987654321",
		});
		if (created.status !== "created") throw new Error("The patient was not created");
		const patientId = created.id;
		await plan("2027-03-20", { patientId });
		await seedAppointment(app, context, mine, { date: "2027-03-20", patientId });
		const { visits } = await listUpcomingVisits(app.repos, context);
		expect(visits).toMatchObject([
			{
				of: "appointment",
				patientHint: "Resp. Responsável Teste",
				whatsAppUrl: "https://wa.me/5511987654321",
			},
		]);
	});

	it("says when the patient was deactivated, of a follow-up and of an appointment", async () => {
		await plan("2027-03-20");
		await seedAppointment(app, context, mine, { date: "2027-03-21" });
		const active = async () =>
			(await listUpcomingVisits(app.repos, context)).visits.map(
				(visit) => visit.patientActive,
			);
		expect(await active()).toEqual([true, true]);
		await setPatientActive(app.repos, context, { id: mine.patientId, active: false });
		expect(await active()).toEqual([false, false]);
	});

	it("lists the first ones and counts them all", async () => {
		for (let day = 0; day <= HOME_LIST_SHOWN; day += 1) {
			await plan(addDays("2027-03-15", day));
		}
		const { upcoming } = await home();
		expect(upcoming.count).toBe(HOME_LIST_SHOWN + 1);
		expect(upcoming.visits).toHaveLength(HOME_LIST_SHOWN);
		expect(upcoming.visits.at(-1)?.date).toBe("2027-03-19");
	});
});

describe("open charges", () => {
	it("joins balances of any month and other revenue, overdue first", async () => {
		const partly = await seedAppointment(app, context, mine, {
			date: "2026-11-10",
			amountCents: 15_000,
		});
		await registerReceipt(app.repos, context, {
			appointmentId: partly,
			date: "2026-11-10",
			amountCents: 5000,
		});
		await seedAppointment(app, context, mine, {
			date: "2027-04-05",
			amountCents: 50_000,
		});
		await expectRevenue("2027-04-01", 120_000);
		await expectRevenue("2027-03-14", 50_000);

		const { charges } = await home();
		expect(charges).toMatchObject({ count: 4, totalCents: 230_000, overdueCount: 1 });
		expect(
			charges.items.map(({ of, date, amountCents }) => [of, date, amountCents]),
		).toEqual([
			["other", "2027-03-14", 50_000],
			["appointment", "2026-11-10", 10_000],
			["other", "2027-04-01", 120_000],
			["appointment", "2027-04-05", 50_000],
		]);
	});

	it("lists the first ones and adds them all", async () => {
		for (let day = 10; day < 10 + HOME_LIST_SHOWN + 2; day += 1) {
			await seedAppointment(app, context, mine, {
				date: `2027-01-${day}`,
				amountCents: 1000,
			});
		}
		await expectRevenue("2027-01-01", 500);
		const { charges } = await home();
		expect(charges.count).toBe(HOME_LIST_SHOWN + 3);
		expect(charges.totalCents).toBe((HOME_LIST_SHOWN + 2) * 1000 + 500);
		expect(charges.items).toHaveLength(HOME_LIST_SHOWN);
		expect(charges.items[0]).toMatchObject({ of: "other", overdue: true });
		expect(charges.items[1]?.date).toBe("2027-01-10");
	});
});

it("never shows another clinic's records", async () => {
	await plan("2027-03-20");
	await seedAppointment(app, context, mine, { date: "2027-03-21" });
	await expectRevenue("2027-03-01", 1000);
	const theirs = await home(other);
	expect(theirs.upcoming.count).toBe(0);
	expect(theirs.charges.count).toBe(0);
	expect(theirs.isNew).toBe(true);
});
