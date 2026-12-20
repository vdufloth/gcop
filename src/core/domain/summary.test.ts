import { describe, expect, it } from "vitest";
import { partnerReport } from "./partner-report.ts";
import {
	isForecastMonth,
	monthlySummary,
	realizedTotals,
	type SummaryEntry,
	sumSummaries,
} from "./summary.ts";

const terms = { hasInvoice: true, taxRateBps: 600, commissionRateBps: 4000 };

/** A stored entry has more than a statement reads; the extras must not matter. */
type StoredEntry = SummaryEntry & { id: string; kind: "appointment" } & typeof terms;

const entry = (partial: Partial<StoredEntry>): StoredEntry => ({
	id: "e",
	kind: "appointment",
	date: "2027-03-10",
	partnerId: "p1",
	amountCents: 40_000,
	materialCents: 0,
	receivedCents: 0,
	...terms,
	...partial,
});

describe("monthlySummary", () => {
	// March: one entry of 400 (material 50), half paid in March, half in April.
	const entries = [
		entry({ id: "e1", materialCents: 5000, receivedCents: 40_000 }),
		entry({ id: "e2", date: "2027-04-02", partnerId: null, commissionRateBps: 0 }),
	];
	const receipts = [
		{ date: "2027-03-10", amountCents: 20_000, terms: { partnerId: "p1", ...terms } },
		{ date: "2027-04-05", amountCents: 20_000, terms: { partnerId: "p1", ...terms } },
	];

	it("books revenue and material by entry date, cash by receipt date", () => {
		const march = monthlySummary({
			month: "2027-03",
			entries,
			receipts,
			fixedCostsCents: 3000,
		});
		expect(march).toMatchObject({
			revenueCents: 40_000,
			entryCount: 1,
			openCents: 0,
			materialCents: 5000,
			receivedCents: 20_000,
			taxCents: 1200,
			transferTotalCents: 13_000,
			// 20000 − 1200 − 8000 − 5000 (material)
			profitBeforeFixedCostsCents: 5800,
			fixedCostsCents: 3000,
			netProfitCents: 2800,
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

	it("carries later installments to the month they were received", () => {
		const april = monthlySummary({
			month: "2027-04",
			entries,
			receipts,
			fixedCostsCents: 0,
		});
		expect(april).toMatchObject({
			revenueCents: 40_000,
			openCents: 40_000,
			entryCount: 1,
			materialCents: 0,
			receivedCents: 20_000,
			taxCents: 1200,
			profitBeforeFixedCostsCents: 10_800,
		});
		expect(april.partners).toEqual([
			{ partnerId: "p1", commissionCents: 8000, materialCents: 0, transferCents: 8000 },
		]);
	});

	it("is all zeros for an empty month", () => {
		const empty = monthlySummary({
			month: "2027-01",
			entries,
			receipts,
			fixedCostsCents: 0,
		});
		expect(empty.revenueCents).toBe(0);
		expect(empty.netProfitCents).toBe(0);
		expect(empty.partners).toEqual([]);
	});
});

describe("partnerReport", () => {
	it("lists commissions by receipt month and material by entry month", () => {
		const report = partnerReport({
			partnerId: "p1",
			month: "2027-04",
			receipts: [
				{
					receiptId: "r1",
					date: "2027-04-05",
					amountCents: 20_000,
					entry: { id: "e1", date: "2027-03-10", kind: "appointment" },
					terms: { partnerId: "p1", ...terms },
				},
				{
					receiptId: "r2",
					date: "2027-04-06",
					amountCents: 10_000,
					entry: { id: "e9", date: "2027-04-06", kind: "appointment" },
					terms: { partnerId: "p2", ...terms },
				},
			],
			entries: [
				{
					id: "e1",
					kind: "appointment",
					date: "2027-03-10",
					partnerId: "p1",
					materialCents: 5000,
				},
				{
					id: "e3",
					kind: "contract",
					date: "2027-04-20",
					partnerId: "p1",
					materialCents: 1500,
				},
			],
		});
		expect(report.commissions).toHaveLength(1);
		expect(report.commissions[0]).toMatchObject({
			entryId: "e1",
			commissionCents: 8000,
		});
		expect(report.materials).toEqual([
			{
				entryId: "e3",
				entryKind: "contract",
				entryDate: "2027-04-20",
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
			entries: [entry({ date: `${month}-10`, materialCents: 100 })],
			receipts: [],
			fixedCostsCents: 1000,
		}),
	);

	it("adds only the months up to the current one", () => {
		const totals = realizedTotals(months, "2027-03");
		expect(totals).toMatchObject({
			entryCount: 2,
			revenueCents: 80_000,
			fixedCostsCents: 2000,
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
