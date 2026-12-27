import { beforeEach, describe, expect, it } from "vitest";
import {
	expenseOfMonth,
	seedExpense,
	seedRecurringExpense,
} from "../../test-support/expense-fixtures.ts";
import {
	appointmentOf,
	type RevenueFixture,
	seedAppointment,
	seedInvoice,
	seedRevenueFixture,
} from "../../test-support/revenue-fixtures.ts";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import type { MonthlySummary } from "../domain/summary.ts";
import { getAppointment, updateAppointment } from "./appointments.ts";
import type { ClinicContext } from "./context.ts";
import { endExpenseSeries } from "./expense-series.ts";
import { updateExpense } from "./expenses.ts";
import { createOtherRevenue } from "./other-revenues.ts";
import { setPartnerActive } from "./partners.ts";
import { createPaymentMethod } from "./payment-methods.ts";
import { createProcedure } from "./procedures.ts";
import { registerReceipt } from "./receipts.ts";
import {
	getMonthlySummary,
	getMonthStatement,
	getYearlyStatement,
	getYearlySummary,
	type StatementMonth,
} from "./summaries.ts";

let app: TestApp;
let context: ClinicContext;
let mine: RevenueFixture;

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	mine = await seedRevenueFixture(app, context);
});

async function receive(
	appointmentId: string,
	date: string,
	amountCents: number,
	paymentMethodId?: string,
): Promise<void> {
	await registerReceipt(app.repos, context, {
		appointmentId,
		date,
		amountCents,
		paymentMethodId,
	});
}

/** The same clinic seen from January 2028: 2027 is a year gone by. */
function nextYear(): ClinicContext {
	return { ...context, today: "2028-01-15" };
}

async function monthsOf(year = 2027): Promise<StatementMonth[]> {
	return (await getYearlyStatement(app.repos, context, { year })).months;
}

/** March is index 2. */
const MARCH = 2;
const APRIL = 3;

describe("getYearlyStatement", () => {
	it("books value by appointment date, invoices by issue date and cash by receipt date", async () => {
		// 400,00 billed in March (invoice 6%, Parceira A 40%): 150 in March, 250 in April.
		const appointmentId = await seedAppointment(app, context, mine);
		await receive(appointmentId, "2027-03-20", 15_000);
		await receive(appointmentId, "2027-04-05", 25_000);
		await seedInvoice(app, context, appointmentId, { issueDate: "2027-04-30" });

		const months = await monthsOf();

		expect(months[MARCH]).toMatchObject({
			month: "2027-03",
			appointmentCount: 1,
			billedCents: 40_000,
			openCents: 0,
			invoicedCents: 0,
			receivedCents: 15_000,
			taxCents: 0,
			commissionCents: 6000,
			profitBeforeExpensesCents: 9000,
		});
		expect(months[APRIL]).toMatchObject({
			appointmentCount: 0,
			billedCents: 0,
			invoicedCents: 40_000,
			receivedCents: 25_000,
			taxCents: 2400,
			commissionCents: 10_000,
			profitBeforeExpensesCents: 12_600,
		});
	});

	it("keeps a month as realized after the appointment changes partner", async () => {
		const appointmentId = await seedAppointment(app, context, mine);
		await receive(appointmentId, "2027-03-20", 10_000);
		const { appointment } = await getAppointment(app.repos, context, {
			id: appointmentId,
		});
		await updateAppointment(app.repos, context, {
			id: appointmentId,
			version: appointment.version,
			...appointmentOf(mine, { partnerId: mine.otherPartnerId }),
		});
		await receive(appointmentId, "2027-04-05", 10_000);

		const statement = await getYearlyStatement(app.repos, context, { year: 2027 });
		const [march, april] = [statement.months[MARCH], statement.months[APRIL]];

		// March: Parceira A at 40%, as registered.
		expect(march).toMatchObject({ commissionCents: 4000 });
		expect(march?.partners).toEqual([
			{
				partnerId: mine.partnerId,
				commissionCents: 4000,
				materialCents: 0,
				transferCents: 4000,
			},
		]);
		// April: Parceira B at 25%.
		expect(april).toMatchObject({ commissionCents: 2500 });
		expect(april?.partners[0]?.partnerId).toBe(mine.otherPartnerId);
		// One transfer column per partner owed in the year, by name.
		expect(statement.partners).toEqual([
			{ partnerId: mine.partnerId, name: "Parceira A" },
			{ partnerId: mine.otherPartnerId, name: "Parceira B" },
		]);
	});

	it("charges material to the month of the appointment, whenever it is paid", async () => {
		const appointmentId = await seedAppointment(app, context, mine, {
			materialCents: 5000,
			hasInvoice: false,
		});
		await receive(appointmentId, "2027-04-05", 40_000);

		const months = await monthsOf();

		expect(months[MARCH]).toMatchObject({
			materialCents: 5000,
			receivedCents: 0,
			transferTotalCents: 5000,
			profitBeforeExpensesCents: -5000,
		});
		expect(months[APRIL]).toMatchObject({
			materialCents: 0,
			commissionCents: 16_000,
			transferTotalCents: 16_000,
			profitBeforeExpensesCents: 24_000,
		});
	});

	it("takes out the expenses due in each month", async () => {
		const id = await seedRecurringExpense(app, context, {
			amountCents: 100_000,
			startMonth: "2027-02",
		});
		const march = await expenseOfMonth(app, context, id, "2027-03");
		await updateExpense(app.repos, context, {
			...march,
			amountCents: 120_000,
		});
		await endExpenseSeries(app.repos, context, {
			id,
			version: 1,
			fromMonth: "2027-06",
		});
		const appointmentId = await seedAppointment(app, context, mine, {
			partnerId: null,
		});
		await seedInvoice(app, context, appointmentId);
		await receive(appointmentId, "2027-03-10", 40_000);

		const months = await monthsOf();

		expect(months.map((month) => month.expensesCents)).toEqual([
			0, 100_000, 120_000, 100_000, 100_000, 0, 0, 0, 0, 0, 0, 0,
		]);
		// 400,00 − 6% of tax = 376,00; minus 1.200,00 of expenses.
		expect(months[MARCH]).toMatchObject({
			profitBeforeExpensesCents: 37_600,
			netProfitCents: 37_600 - 120_000,
		});
		expect(months[APRIL]?.netProfitCents).toBe(-100_000);
	});

	it("totals every column as the sum of the months", async () => {
		const first = await seedAppointment(app, context, mine, { materialCents: 3333 });
		const second = await seedAppointment(app, context, mine, {
			date: "2027-05-02",
			partnerId: mine.otherPartnerId,
			amountCents: 12_345,
		});
		await seedAppointment(app, context, mine, { date: "2027-12-31", amountCents: 999 });
		await receive(first, "2027-03-11", 11_111);
		await receive(first, "2027-06-01", 33_333);
		await receive(second, "2027-05-02", 12_345);
		await seedRecurringExpense(app, context, {
			description: "Internet",
			category: "Internet e telefone",
			amountCents: 9990,
			startMonth: "2027-04",
		});

		// Seen from January 2028, the whole of 2027 has happened.
		const { months, totals } = await getYearlyStatement(app.repos, nextYear(), {
			year: 2027,
		});
		if (totals === null) throw new Error("A past year has totals");
		const sum = (column: (month: MonthlySummary) => number) =>
			months.reduce((total, month) => total + column(month), 0);

		expect(totals.appointmentCount).toBe(3);
		expect(totals.billedCents).toBe(40_000 + 12_345 + 999);
		expect(totals.receivedCents).toBe(56_789);
		expect(totals.expensesCents).toBe(9 * 9990);
		// The first appointment was overpaid by 44,44: it does not reduce the open amount.
		expect(totals.openCents).toBe(999);
		expect(totals.overpaidCents).toBe(4444);
		expect(months.every((month) => !month.forecast)).toBe(true);
		for (const column of [
			"appointmentCount",
			"invoicedCents",
			"billedCents",
			"receivedCents",
			"taxCents",
			"commissionCents",
			"materialCents",
			"transferTotalCents",
			"profitBeforeExpensesCents",
			"expensesCents",
			"netProfitCents",
			"openCents",
		] as const) {
			expect(totals[column], column).toBe(sum((month) => month[column]));
		}
		for (const partner of totals.partners) {
			const ofPartner = (month: MonthlySummary) =>
				month.partners.find((row) => row.partnerId === partner.partnerId)
					?.transferCents ?? 0;
			expect(partner.transferCents).toBe(sum(ofPartner));
		}
		expect(totals.netProfitCents).toBe(
			totals.receivedCents -
				totals.taxCents -
				totals.commissionCents -
				totals.materialCents -
				totals.expensesCents,
		);
	});

	it("leaves out the neighbouring years and partners without transfers", async () => {
		const before = await seedAppointment(app, context, mine, { date: "2026-12-31" });
		await receive(before, "2027-01-02", 10_000);
		await seedAppointment(app, context, mine, {
			date: "2028-01-01",
			partnerId: mine.otherPartnerId,
		});

		const statement = await getYearlyStatement(app.repos, context, { year: 2027 });

		expect(statement.totals).toMatchObject({
			appointmentCount: 0,
			billedCents: 0,
			receivedCents: 10_000,
			openCents: 0,
		});
		// Both partners are active, so both keep their column, owed or not.
		expect(statement.partners.map((partner) => partner.name)).toEqual([
			"Parceira A",
			"Parceira B",
		]);
	});

	it("gives a column to who has movement or is active, and to what has no partner", async () => {
		const appointmentId = await seedAppointment(app, context, mine);
		await receive(appointmentId, "2027-02-10", 10_000);
		await setPartnerActive(app.repos, context, { id: mine.partnerId, active: false });
		await setPartnerActive(app.repos, context, {
			id: mine.otherPartnerId,
			active: false,
		});
		await seedAppointment(app, context, mine, {
			date: "2027-01-05",
			partnerId: null,
			materialCents: 700,
		});

		const statement = await getYearlyStatement(app.repos, context, { year: 2027 });

		// Parceira B is inactive and has nothing in the year: no column.
		expect(statement.partners).toEqual([
			{ partnerId: mine.partnerId, name: "Parceira A" },
			{ partnerId: null, name: null },
		]);
		expect(statement.totals?.transferTotalCents).toBe(4000 + 700);
		expect(statement.totals?.transferTotalCents).toBe(
			(statement.totals?.commissionCents ?? 0) + (statement.totals?.materialCents ?? 0),
		);
	});

	/*
	 * TEST_NOW is 15/03/2027: January to March have happened, April on is a
	 * forecast. The fixed costs of the months ahead must not show up as a loss
	 * already made.
	 */
	it("totals the current year only up to the current month", async () => {
		await seedRecurringExpense(app, context, {
			amountCents: 100_000,
			startMonth: "2027-01",
		});
		const appointmentId = await seedAppointment(app, context, mine, {
			partnerId: null,
		});
		await receive(appointmentId, "2027-03-10", 40_000);
		await seedInvoice(app, context, appointmentId);
		// Dated ahead: billed in May, a forecast for now.
		await seedAppointment(app, context, mine, { date: "2027-05-02", partnerId: null });

		const statement = await getYearlyStatement(app.repos, context, { year: 2027 });

		expect(statement.months.map((month) => month.forecast)).toEqual([
			false,
			false,
			false,
			true,
			true,
			true,
			true,
			true,
			true,
			true,
			true,
			true,
		]);
		expect(statement.totalsThrough).toBe("2027-03");
		expect(statement.totals).toMatchObject({
			appointmentCount: 1,
			billedCents: 40_000,
			receivedCents: 40_000,
			expensesCents: 300_000,
			// 400,00 − 24,00 of tax − 3 × 1.000,00
			netProfitCents: 37_600 - 300_000,
		});
		// The months ahead still carry their own figures.
		expect(statement.months[4]).toMatchObject({
			billedCents: 40_000,
			expensesCents: 100_000,
		});
	});

	it("totals a past year whole and gives a year ahead no realized total", async () => {
		await seedRecurringExpense(app, context, {
			amountCents: 100_000,
			startMonth: "2026-01",
		});

		const past = await getYearlyStatement(app.repos, context, { year: 2026 });
		const ahead = await getYearlyStatement(app.repos, context, { year: 2028 });

		expect(past.totals?.expensesCents).toBe(1_200_000);
		expect(past.totalsThrough).toBe("2026-12");
		expect(past.months.some((month) => month.forecast)).toBe(false);
		expect(ahead.totals).toBeNull();
		expect(ahead.totalsThrough).toBeNull();
		expect(ahead.months.every((month) => month.forecast)).toBe(true);
		expect(ahead.months[0]?.netProfitCents).toBe(-100_000);
	});

	/*
	 * An appointment of December paid in January: the appointment's year shows it paid (the
	 * balance counts every receipt, whenever it came) but none of that cash;
	 * the receipt's year gets the cash and the commission.
	 */
	it("books a receipt of the next year in that year, and the appointment as paid in its own", async () => {
		const appointmentId = await seedAppointment(app, context, mine, {
			date: "2027-12-20",
		});
		await receive(appointmentId, "2028-01-05", 40_000);
		const later = { ...context, today: "2028-02-10" };

		const appointmentYear = await getYearlyStatement(app.repos, later, { year: 2027 });
		const receiptYear = await getYearlyStatement(app.repos, later, { year: 2028 });

		expect(appointmentYear.totals).toMatchObject({
			appointmentCount: 1,
			billedCents: 40_000,
			openCents: 0,
			receivedCents: 0,
			taxCents: 0,
			commissionCents: 0,
			netProfitCents: 0,
		});
		expect(receiptYear.totals).toMatchObject({
			appointmentCount: 0,
			billedCents: 0,
			openCents: 0,
			receivedCents: 40_000,
			taxCents: 0,
			commissionCents: 16_000,
			profitBeforeExpensesCents: 24_000,
		});
		expect(receiptYear.months[0]?.partners).toEqual([
			{
				partnerId: mine.partnerId,
				commissionCents: 16_000,
				materialCents: 0,
				transferCents: 16_000,
			},
		]);
	});

	it("defaults to the current year and agrees with getYearlySummary", async () => {
		await seedAppointment(app, context, mine);
		const statement = await getYearlyStatement(app.repos, context);
		expect(statement.year).toBe(2027);
		expect(statement.currentMonth).toBe("2027-03");
		expect(statement.months.map(({ forecast: _forecast, ...month }) => month)).toEqual(
			await getYearlySummary(app.repos, context, { year: 2027 }),
		);
	});

	it("shows nothing of another clinic", async () => {
		const appointmentId = await seedAppointment(app, context, mine, {
			materialCents: 100,
		});
		await receive(appointmentId, "2027-03-10", 40_000);
		await seedRecurringExpense(app, context, {
			amountCents: 100_000,
			startMonth: "2027-01",
		});
		const other = await app.seedClinic("outra", "user-2");

		const statement = await getYearlyStatement(app.repos, other, { year: 2027 });
		const detail = await getMonthStatement(app.repos, other, { month: "2027-03" });

		expect(statement.partners).toEqual([]);
		expect(statement.totals).toMatchObject({
			appointmentCount: 0,
			billedCents: 0,
			receivedCents: 0,
			expensesCents: 0,
			netProfitCents: 0,
		});
		expect(detail.expenses).toEqual([]);
		expect(detail.byProcedure).toEqual([]);
		expect(detail.byMethod).toEqual([]);
	});
});

describe("getMonthStatement", () => {
	it("splits what was received into appointments and other revenue", async () => {
		const appointment = await seedAppointment(app, context, mine);
		const revenue = {
			payerId: mine.payerId,
			description: "Horas contratadas",
			hasInvoice: true,
		};
		await receive(appointment, "2027-03-10", 10_000);
		await createOtherRevenue(app.repos, context, {
			...revenue,
			date: "2027-03-05",
			amountCents: 50_000,
		});
		// Still expected: in no total until it arrives.
		await createOtherRevenue(app.repos, context, {
			...revenue,
			expectedDate: "2027-03-01",
			amountCents: 900_000,
		});

		const march = await getMonthStatement(app.repos, context, { month: "2027-03" });

		expect(march.bySource).toEqual([
			{ source: "appointment", count: 1, receivedCents: 10_000 },
			{ source: "other", count: 1, receivedCents: 50_000 },
		]);
		expect(march.summary.billedCents).toBe(40_000);
		expect(march.summary.openCents).toBe(30_000);
		expect(march.summary.receivedCents).toBe(60_000);
	});

	it("breaks the month down by procedure, payment method, partner and fixed cost", async () => {
		const procedure = await createProcedure(app.repos, context, { name: "Limpeza" });
		const pix = await createPaymentMethod(app.repos, context, { name: "Pix" });
		const first = await seedAppointment(app, context, mine, {
			procedureId: procedure.id,
			materialCents: 2000,
		});
		const second = await seedAppointment(app, context, mine, {
			procedureId: procedure.id,
			partnerId: null,
			amountCents: 10_000,
		});
		await seedAppointment(app, context, mine, { partnerId: null, amountCents: 60_000 });
		await receive(first, "2027-03-10", 40_000, pix.id);
		await receive(second, "2027-03-11", 10_000);
		await seedRecurringExpense(app, context, {
			amountCents: 100_000,
			startMonth: "2027-01",
		});
		const phone = await seedRecurringExpense(app, context, {
			description: "Telefone",
			category: "Internet e telefone",
			amountCents: 5000,
			startMonth: "2027-01",
		});
		await seedRecurringExpense(app, context, {
			description: "Ainda não começou",
			amountCents: 7000,
			startMonth: "2027-04",
		});
		const marchPhone = await expenseOfMonth(app, context, phone, "2027-03");
		await updateExpense(app.repos, context, { ...marchPhone, amountCents: 6500 });
		await seedExpense(app, context, {
			description: "Internet extra",
			category: "Internet e telefone",
			amountCents: 1000,
			dueDate: "2027-03-20",
		});
		// The tax guide is money out, but the Resumo calculates the tax itself.
		await seedExpense(app, context, {
			description: "Guia do mês",
			category: "Impostos sobre a receita",
			amountCents: 9999,
			dueDate: "2027-03-20",
		});

		const march = await getMonthStatement(app.repos, context, { month: "2027-03" });

		expect(march.byProcedure).toEqual([
			{
				procedureId: null,
				procedureName: null,
				appointmentCount: 1,
				billedCents: 60_000,
			},
			{
				procedureId: procedure.id,
				procedureName: "Limpeza",
				appointmentCount: 2,
				billedCents: 50_000,
			},
		]);
		expect(march.byMethod).toEqual([
			{
				paymentMethodId: pix.id,
				paymentMethodName: "Pix",
				count: 1,
				receivedCents: 40_000,
			},
			{
				paymentMethodId: null,
				paymentMethodName: null,
				count: 1,
				receivedCents: 10_000,
			},
		]);
		expect(march.transfers).toEqual([
			{
				partnerId: mine.partnerId,
				partner: { id: mine.partnerId, name: "Parceira A", active: true },
				commissionCents: 16_000,
				materialCents: 2000,
				transferCents: 18_000,
			},
			// Active, nothing in the month: listed with zeros.
			{
				partnerId: mine.otherPartnerId,
				partner: { id: mine.otherPartnerId, name: "Parceira B", active: true },
				commissionCents: 0,
				materialCents: 0,
				transferCents: 0,
			},
		]);
		expect(march.expenses).toEqual([
			{
				categoryId: expect.any(String),
				categoryName: "Aluguel e condomínio",
				groupName: "Ocupação",
				amountCents: 100_000,
				count: 1,
			},
			{
				categoryId: expect.any(String),
				categoryName: "Internet e telefone",
				groupName: "Ocupação",
				amountCents: 7500,
				count: 2,
			},
		]);
		expect(march.summary.expensesCents).toBe(107_500);
	});

	it("is the same month as the yearly table and the home card, to the cent", async () => {
		const appointmentId = await seedAppointment(app, context, mine, {
			materialCents: 1234,
		});
		await receive(appointmentId, "2027-03-10", 33_333);
		await seedInvoice(app, context, appointmentId, { amountCents: 33_333 });
		await seedRecurringExpense(app, context, {
			amountCents: 100_001,
			startMonth: "2027-01",
		});

		const home = await getMonthlySummary(app.repos, context);
		const detail = await getMonthStatement(app.repos, context);
		const months = await monthsOf();

		expect(home.month).toBe("2027-03");
		expect(detail.summary).toEqual(home);
		const { forecast: _forecast, ...marchOfYear } = months[MARCH] as StatementMonth;
		expect(marchOfYear).toEqual(home);
		// 333,33 − 20,00 (6%) − 133,33 (40%) − 12,34 (material) − 1.000,01
		expect(home.netProfitCents).toBe(33_333 - 2000 - 13_333 - 1234 - 100_001);
	});

	it("refuses a malformed month and one outside the years the app works with", async () => {
		for (const month of ["2027-3", "0001-01", "2100-01"]) {
			await expect(getMonthStatement(app.repos, context, { month })).rejects.toThrow(
				"Mês inválido.",
			);
		}
	});

	it("shows material without a partner as its own transfer line, so the lines add up", async () => {
		const withPartner = await seedAppointment(app, context, mine, {
			materialCents: 2000,
		});
		await receive(withPartner, "2027-03-10", 10_000);
		await seedAppointment(app, context, mine, { partnerId: null, materialCents: 3500 });

		const march = await getMonthStatement(app.repos, context, { month: "2027-03" });

		expect(
			march.transfers.map((row) => [row.partner?.name ?? null, row.transferCents]),
		).toEqual([
			["Parceira A", 6000],
			["Parceira B", 0],
			[null, 3500],
		]);
		const listed = march.transfers.reduce((sum, row) => sum + row.transferCents, 0);
		expect(listed).toBe(march.summary.commissionCents + march.summary.materialCents);
		expect(listed).toBe(march.summary.transferTotalCents);
		expect(march.summary.materialCents).toBe(5500);
	});

	it("flags a month ahead of the current one as a forecast", async () => {
		const march = await getMonthStatement(app.repos, context, { month: "2027-03" });
		const april = await getMonthStatement(app.repos, context, { month: "2027-04" });
		expect([march.forecast, april.forecast]).toEqual([false, true]);
	});
});
