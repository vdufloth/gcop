import { describe, expect, it } from "vitest";
import { partnerReport } from "./partner-report.ts";
import {
	isForecastMonth,
	monthlySummary,
	realizedTotals,
	type SummaryAppointment,
	sumSummaries,
} from "./summary.ts";

const terms = { hasInvoice: true, taxRateBps: 600, commissionRateBps: 4000 };

/** A stored appointment has more than a statement reads; the extras must not matter. */
type StoredAppointment = SummaryAppointment & { id: string } & typeof terms;

const appointment = (partial: Partial<StoredAppointment>): StoredAppointment => ({
	id: "e",
	date: "2027-03-10",
	partnerId: "p1",
	amountCents: 40_000,
	materialCents: 0,
	receivedCents: 0,
	...terms,
	...partial,
});

describe("monthlySummary", () => {
	// March: one appointment of 400 (material 50), half paid in March, half in April.
	const appointments = [
		appointment({ id: "e1", materialCents: 5000, receivedCents: 40_000 }),
		appointment({
			id: "e2",
			date: "2027-04-02",
			partnerId: null,
			commissionRateBps: 0,
		}),
	];
	const receipts = [
		{ date: "2027-03-10", amountCents: 20_000, terms: { partnerId: "p1", ...terms } },
		{ date: "2027-04-05", amountCents: 20_000, terms: { partnerId: "p1", ...terms } },
	];

	// One invoice for the whole value, issued in April.
	const invoices = [{ issueDate: "2027-04-01", amountCents: 40_000, taxRateBps: 600 }];

	it("books the appointments' value and material by appointment date, cash by receipt date", () => {
		const march = monthlySummary({
			month: "2027-03",
			appointments,
			receipts,
			invoices,
			expensesCents: 3000,
		});
		expect(march).toMatchObject({
			billedCents: 40_000,
			appointmentCount: 1,
			openCents: 0,
			materialCents: 5000,
			receivedCents: 20_000,
			invoicedCents: 0,
			taxCents: 0,
			transferTotalCents: 13_000,
			// 20000 − 8000 − 5000 (material)
			profitBeforeExpensesCents: 7000,
			expensesCents: 3000,
			netProfitCents: 4000,
		});
		expect(march.partners).toEqual([
			{
				partnerId: "p1",
				commissionCents: 8000,
				materialCents: 5000,
				transferCents: 13_000,
			},
		]);
	});

	it("books invoices and their tax by issue date, later installments when received", () => {
		const april = monthlySummary({
			month: "2027-04",
			appointments,
			receipts,
			invoices,
			expensesCents: 0,
		});
		expect(april).toMatchObject({
			billedCents: 40_000,
			openCents: 40_000,
			appointmentCount: 1,
			materialCents: 0,
			receivedCents: 20_000,
			invoicedCents: 40_000,
			taxCents: 2400,
			profitBeforeExpensesCents: 9600,
		});
		expect(april.partners).toEqual([
			{ partnerId: "p1", commissionCents: 8000, materialCents: 0, transferCents: 8000 },
		]);
	});

	it("is all zeros for an empty month", () => {
		const empty = monthlySummary({
			month: "2027-01",
			appointments,
			receipts,
			invoices,
			expensesCents: 0,
		});
		expect(empty.billedCents).toBe(0);
		expect(empty.netProfitCents).toBe(0);
		expect(empty.partners).toEqual([]);
	});
});

describe("partnerReport", () => {
	it("lists commissions by receipt month and material by appointment month", () => {
		const report = partnerReport({
			partnerId: "p1",
			month: "2027-04",
			receipts: [
				{
					receiptId: "r1",
					date: "2027-04-05",
					amountCents: 20_000,
					appointment: { id: "e1", date: "2027-03-10" },
					terms: { partnerId: "p1", ...terms },
				},
				{
					receiptId: "r2",
					date: "2027-04-06",
					amountCents: 10_000,
					appointment: { id: "e9", date: "2027-04-06" },
					terms: { partnerId: "p2", ...terms },
				},
			],
			appointments: [
				{
					id: "e1",
					date: "2027-03-10",
					partnerId: "p1",
					materialCents: 5000,
				},
				{
					id: "e3",
					date: "2027-04-20",
					partnerId: "p1",
					materialCents: 1500,
				},
			],
		});
		expect(report.commissions).toHaveLength(1);
		expect(report.commissions[0]).toMatchObject({
			appointmentId: "e1",
			commissionCents: 8000,
		});
		expect(report.materials).toEqual([
			{
				appointmentId: "e3",
				appointmentDate: "2027-04-20",
				materialCents: 1500,
			},
		]);
		expect(report.totalCents).toBe(9500);
	});
});

describe("realizedTotals", () => {
	const months = ["2027-02", "2027-03", "2027-04"].map((month) =>
		monthlySummary({
			month,
			appointments: [appointment({ date: `${month}-10`, materialCents: 100 })],
			receipts: [],
			invoices: [],
			expensesCents: 1000,
		}),
	);

	it("adds only the months up to the current one", () => {
		const totals = realizedTotals(months, "2027-03");
		expect(totals).toMatchObject({
			appointmentCount: 2,
			billedCents: 80_000,
			expensesCents: 2000,
			netProfitCents: -2200,
		});
	});

	it("adds the whole of a past year", () => {
		expect(realizedTotals(months, "2028-01")).toEqual(sumSummaries(months));
	});

	it("has no realized total for months wholly ahead", () => {
		expect(realizedTotals(months, "2027-01")).toBeNull();
	});

	it("tells a forecast month from one that has happened", () => {
		expect(isForecastMonth("2027-04", "2027-03")).toBe(true);
		expect(isForecastMonth("2027-03", "2027-03")).toBe(false);
	});
});
