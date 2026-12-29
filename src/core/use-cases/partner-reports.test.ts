import { beforeEach, describe, expect, it } from "vitest";
import {
	appointmentOf,
	type RevenueFixture,
	seedAppointment,
	seedPatient,
	seedRevenueFixture,
} from "../../test-support/revenue-fixtures.ts";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import { getAppointment, updateAppointment } from "./appointments.ts";
import type { ClinicContext } from "./context.ts";
import { createOtherRevenue } from "./other-revenues.ts";
import { getPartnerReport, listPartnerTransfers } from "./partner-reports.ts";
import { createPartner, setPartnerActive } from "./partners.ts";
import { registerReceipt } from "./receipts.ts";
import { getMonthStatement } from "./summaries.ts";

const MARCH = "2027-03";
const APRIL = "2027-04";

let app: TestApp;
let context: ClinicContext;
let other: ClinicContext;
let mine: RevenueFixture;

async function receive(appointmentId: string, date: string, amountCents: number) {
	const { id } = await registerReceipt(app.repos, context, {
		appointmentId,
		date,
		amountCents,
	});
	return id;
}

/** Moves an appointment to another partner, as its edit form would. */
async function changePartner(appointmentId: string, partnerId: string): Promise<void> {
	const { appointment } = await getAppointment(app.repos, context, {
		id: appointmentId,
	});
	await updateAppointment(app.repos, context, {
		id: appointmentId,
		version: appointment.version,
		...appointmentOf(mine, {
			date: appointment.date,
			amountCents: appointment.amountCents,
			materialCents: appointment.materialCents,
		}),
		partnerId,
	});
}

function reportOf(partnerId: string, month: string) {
	return getPartnerReport(app.repos, context, { month, partnerId });
}

/**
 * The overview against the month statement, row by row and to the cent, and
 * each partner's own report against its row.
 */
async function expectSummaryAgrees(month: string): Promise<void> {
	const statement = await getMonthStatement(app.repos, context, { month });
	const transfers = await listPartnerTransfers(app.repos, context, { month });
	expect(transfers.rows.map(({ paid: _, ...row }) => row)).toEqual(statement.transfers);
	expect(transfers.totalCents).toBe(statement.summary.transferTotalCents);
	expect(transfers.totalCents).toBe(
		statement.summary.commissionCents + statement.summary.materialCents,
	);
	expect(transfers.commissionCents).toBe(statement.summary.commissionCents);
	expect(transfers.materialCents).toBe(statement.summary.materialCents);
	for (const row of transfers.rows) {
		if (row.partner === null) continue;
		const report = await reportOf(row.partner.id, month);
		expect(report.totalCents, row.partner.name).toBe(row.transferCents);
		expect(report.commissionTotalCents).toBe(row.commissionCents);
		expect(report.materialTotalCents).toBe(row.materialCents);
	}
}

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	other = await app.seedClinic("outra", "user-2");
	mine = await seedRevenueFixture(app, context);
});

describe("getPartnerReport", () => {
	it("lists a commission line per receipt of the month, with who and what", async () => {
		const appointmentId = await seedAppointment(app, context, mine, {
			date: "2027-02-20",
		});
		await receive(appointmentId, "2027-02-20", 5000);
		const receiptId = await receive(appointmentId, "2027-03-05", 10_000);
		await receive(appointmentId, "2027-04-01", 7000);

		const report = await reportOf(mine.partnerId, MARCH);

		expect(report.commissions).toEqual([
			{
				receiptId,
				appointmentId,
				receiptDate: "2027-03-05",
				appointmentDate: "2027-02-20",
				receivedCents: 10_000,
				commissionRateBps: 4000,
				commissionCents: 4000,
				billedTo: "Paciente Teste",
				what: null,
			},
		]);
		expect(report).toMatchObject({
			month: MARCH,
			partner: { id: mine.partnerId, name: "Parceira A", active: true },
			clinicName: "Clínica exemplo",
			generatedOn: "2027-03-15",
			patientNamesHidden: false,
			materials: [],
			receivedTotalCents: 10_000,
			commissionTotalCents: 4000,
			materialTotalCents: 0,
			totalCents: 4000,
		});
	});

	it("uses the clinic's current month when none is given", async () => {
		const report = await getPartnerReport(app.repos, context, {
			partnerId: mine.partnerId,
		});
		expect(report.month).toBe(MARCH);
	});

	it("keeps an old receipt with the old partner after the appointment changes partner", async () => {
		const appointmentId = await seedAppointment(app, context, mine);
		const early = await receive(appointmentId, "2027-03-10", 10_000);
		await changePartner(appointmentId, mine.otherPartnerId);
		const late = await receive(appointmentId, "2027-03-20", 10_000);

		const first = await reportOf(mine.partnerId, MARCH);
		const second = await reportOf(mine.otherPartnerId, MARCH);

		expect(first.commissions).toMatchObject([
			{ receiptId: early, commissionRateBps: 4000, commissionCents: 4000 },
		]);
		expect(second.commissions).toMatchObject([
			{ receiptId: late, commissionRateBps: 2500, commissionCents: 2500 },
		]);
		await expectSummaryAgrees(MARCH);
	});

	it("gives the material to the appointment's current partner, in the appointment's month", async () => {
		const appointmentId = await seedAppointment(app, context, mine, {
			materialCents: 5000,
		});
		await receive(appointmentId, "2027-04-02", 10_000);

		const march = await reportOf(mine.partnerId, MARCH);
		expect(march.commissions).toEqual([]);
		expect(march.materials).toEqual([
			{
				appointmentId,
				appointmentDate: "2027-03-10",
				materialCents: 5000,
				billedTo: "Paciente Teste",
				what: null,
			},
		]);
		expect(march.totalCents).toBe(5000);

		await changePartner(appointmentId, mine.otherPartnerId);

		expect((await reportOf(mine.partnerId, MARCH)).materials).toEqual([]);
		expect((await reportOf(mine.otherPartnerId, MARCH)).materialTotalCents).toBe(5000);
		// The receipt of April stays with the partner frozen on it.
		expect((await reportOf(mine.partnerId, APRIL)).totalCents).toBe(4000);
		expect((await reportOf(mine.otherPartnerId, APRIL)).totalCents).toBe(0);
		await expectSummaryAgrees(MARCH);
		await expectSummaryAgrees(APRIL);
	});

	it("pays commission on everything received, overpayment included", async () => {
		const appointmentId = await seedAppointment(app, context, mine, {
			amountCents: 10_000,
		});
		await receive(appointmentId, "2027-03-10", 10_000);
		await receive(appointmentId, "2027-03-12", 2500);

		const report = await reportOf(mine.partnerId, MARCH);

		expect(report.commissions.map((line) => line.commissionCents)).toEqual([
			4000, 1000,
		]);
		expect(report.receivedTotalCents).toBe(12_500);
		expect(report.totalCents).toBe(5000);
		await expectSummaryAgrees(MARCH);
	});

	it("rounds the commission receipt by receipt", async () => {
		// 33,33% of 100,01 is 33,3333…: 33,33 each time; 99,99 for three, not 100,00.
		const appointmentId = await seedAppointment(app, context, mine, {
			amountCents: 30_003,
			commissionRateBps: 3333,
		});
		for (const day of ["01", "02", "03"]) {
			await receive(appointmentId, `2027-03-${day}`, 10_001);
		}

		const report = await reportOf(mine.partnerId, MARCH);

		expect(report.commissions.map((line) => line.commissionCents)).toEqual([
			3333, 3333, 3333,
		]);
		expect(report.commissionTotalCents).toBe(9999);
		await expectSummaryAgrees(MARCH);
	});

	it("totals what its lines add up to and matches the monthly summary", async () => {
		const first = await seedAppointment(app, context, mine, { materialCents: 1234 });
		const second = await seedAppointment(app, context, mine, {
			date: "2027-03-11",
			partnerId: mine.otherPartnerId,
			amountCents: 33_333,
			materialCents: 999,
		});
		const withoutPartner = await seedAppointment(app, context, mine, {
			partnerId: null,
			materialCents: 700,
		});
		await receive(first, "2027-03-10", 12_345);
		await receive(second, "2027-03-11", 11_111);
		await receive(second, "2027-03-31", 22_222);
		await receive(withoutPartner, "2027-03-12", 40_000);

		for (const partnerId of [mine.partnerId, mine.otherPartnerId]) {
			const report = await reportOf(partnerId, MARCH);
			const commissions = report.commissions.reduce(
				(total, line) => total + line.commissionCents,
				0,
			);
			const materials = report.materials.reduce(
				(total, line) => total + line.materialCents,
				0,
			);
			expect(report.commissionTotalCents).toBe(commissions);
			expect(report.materialTotalCents).toBe(materials);
			expect(report.totalCents).toBe(commissions + materials);
		}
		expect((await reportOf(mine.partnerId, MARCH)).totalCents).toBe(4938 + 1234);
		expect((await reportOf(mine.otherPartnerId, MARCH)).totalCents).toBe(
			2778 + 5556 + 999,
		);
		await expectSummaryAgrees(MARCH);
	});

	it("names the payer and the description on a line of other revenue", async () => {
		await createOtherRevenue(app.repos, context, {
			date: "2027-03-09",
			payerId: mine.payerId,
			description: "Horas de atendimento",
			partnerId: mine.partnerId,
			amountCents: 100_000,
			hasInvoice: true,
		});

		const report = await getPartnerReport(app.repos, context, {
			month: MARCH,
			partnerId: mine.partnerId,
			hidePatientNames: true,
		});

		expect(report.commissions).toMatchObject([
			{
				billedTo: "Prefeitura Exemplo",
				what: "Horas de atendimento",
				appointmentDate: null,
			},
		]);
		await expectSummaryAgrees(MARCH);
	});

	it("shows initials instead of patient names when asked to hide them", async () => {
		const patientId = await seedPatient(app, context, "Paciente de Exemplo");
		const appointmentId = await seedAppointment(app, context, mine, {
			patientId,
			materialCents: 1000,
		});
		await receive(appointmentId, "2027-03-10", 10_000);

		const report = await getPartnerReport(app.repos, context, {
			month: MARCH,
			partnerId: mine.partnerId,
			hidePatientNames: true,
		});

		expect(report.patientNamesHidden).toBe(true);
		expect(report.commissions[0]?.billedTo).toBe("P. D. E.");
		expect(report.materials[0]?.billedTo).toBe("P. D. E.");
		expect(JSON.stringify(report)).not.toContain("Paciente de Exemplo");
	});

	it("still reports a partner that was deactivated", async () => {
		const appointmentId = await seedAppointment(app, context, mine);
		await receive(appointmentId, "2027-03-10", 10_000);
		await setPartnerActive(app.repos, context, { id: mine.partnerId, active: false });

		const report = await reportOf(mine.partnerId, MARCH);

		expect(report.partner.active).toBe(false);
		expect(report.totalCents).toBe(4000);
	});

	it("does not find a partner of another clinic, nor leak its lines", async () => {
		const appointmentId = await seedAppointment(app, context, mine);
		await receive(appointmentId, "2027-03-10", 10_000);
		const theirs = await seedRevenueFixture(app, other);

		await expect(
			getPartnerReport(app.repos, other, { month: MARCH, partnerId: mine.partnerId }),
		).rejects.toMatchObject({ code: "not_found" });
		const report = await getPartnerReport(app.repos, other, {
			month: MARCH,
			partnerId: theirs.partnerId,
		});
		expect(report).toMatchObject({ commissions: [], materials: [], totalCents: 0 });
	});

	it("refuses a malformed month or a missing partner", async () => {
		await expect(
			getPartnerReport(app.repos, context, {
				month: "2027-3",
				partnerId: mine.partnerId,
			}),
		).rejects.toThrow("Mês inválido.");
		await expect(
			getPartnerReport(app.repos, context, { month: MARCH }),
		).rejects.toThrow();
	});
});

describe("listPartnerTransfers", () => {
	const idle = { commissionCents: 0, materialCents: 0, transferCents: 0 };

	it("lists active partners by name, with zero when nothing happened", async () => {
		const transfers = await listPartnerTransfers(app.repos, context, { month: MARCH });
		const partnerA = { id: mine.partnerId, name: "Parceira A", active: true };
		const partnerB = { id: mine.otherPartnerId, name: "Parceira B", active: true };
		const settlement = {
			status: "none",
			dueDate: "2027-04-10",
			daysLate: 0,
			missingCents: 0,
			excessCents: 0,
		};
		const paid = { payment: null, settlement };
		expect(transfers).toEqual({
			month: MARCH,
			clinicName: "Clínica exemplo",
			generatedOn: "2027-03-15",
			rows: [
				{ partnerId: mine.partnerId, partner: partnerA, ...idle, paid },
				{ partnerId: mine.otherPartnerId, partner: partnerB, ...idle, paid },
			],
			dueDate: "2027-04-10",
			missingCents: 0,
			commissionCents: 0,
			materialCents: 0,
			totalCents: 0,
		});
	});

	it("keeps an inactive partner only in the months it has something", async () => {
		const appointmentId = await seedAppointment(app, context, mine, {
			materialCents: 500,
		});
		await receive(appointmentId, "2027-03-10", 10_000);
		await setPartnerActive(app.repos, context, { id: mine.partnerId, active: false });

		const march = await listPartnerTransfers(app.repos, context, { month: MARCH });
		const april = await listPartnerTransfers(app.repos, context, { month: APRIL });

		expect(march.rows.map((row) => [row.partner?.name, row.transferCents])).toEqual([
			["Parceira A", 4500],
			["Parceira B", 0],
		]);
		expect(march.totalCents).toBe(4500);
		expect(april.rows.map((row) => row.partner?.name)).toEqual(["Parceira B"]);
	});

	it("shows only the clinic's own partners and figures", async () => {
		const appointmentId = await seedAppointment(app, context, mine);
		await receive(appointmentId, "2027-03-10", 10_000);

		const theirs = await listPartnerTransfers(app.repos, other, { month: MARCH });

		expect(theirs).toMatchObject({ month: MARCH, rows: [], totalCents: 0 });
	});

	it("refuses a month outside the years the app works with", async () => {
		await expect(
			listPartnerTransfers(app.repos, context, { month: "0001-01" }),
		).rejects.toThrow("Mês inválido.");
	});

	/*
	 * Everything that could make the overview and the statement disagree, in
	 * one month: an appointment that changed partner between two receipts, a partner
	 * deactivated after its receipt, a receipt at 0%, material with a partner
	 * and material on an appointment without one.
	 */
	it("is the month statement's transfers, row by row, in a mixed month", async () => {
		const moved = await seedAppointment(app, context, mine, { materialCents: 1500 });
		await receive(moved, "2027-03-10", 10_000);
		await changePartner(moved, mine.otherPartnerId);
		await receive(moved, "2027-03-20", 3333);
		const free = await createPartner(app.repos, context, {
			name: "Parceira C",
			commissionRateBps: 0,
		});
		const atZero = await seedAppointment(app, context, mine, { partnerId: free.id });
		await receive(atZero, "2027-03-12", 5000);
		await seedAppointment(app, context, mine, { partnerId: null, materialCents: 2500 });
		await setPartnerActive(app.repos, context, { id: mine.partnerId, active: false });

		const march = await listPartnerTransfers(app.repos, context, { month: MARCH });

		expect(
			march.rows.map((row) => [
				row.partner?.name ?? null,
				row.commissionCents,
				row.materialCents,
				row.transferCents,
			]),
		).toEqual([
			// Inactive now, but the first receipt was registered with it.
			["Parceira A", 4000, 0, 4000],
			// 33,33 × 25% = 8,3325 → 8,33; the material follows the appointment's partner.
			["Parceira B", 833, 1500, 2333],
			["Parceira C", 0, 0, 0],
			[null, 0, 2500, 2500],
		]);
		expect(march.totalCents).toBe(4833 + 4000);
		await expectSummaryAgrees(MARCH);
		await expectSummaryAgrees(APRIL);
	});
});
