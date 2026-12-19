import { describe, expect, it } from "vitest";
import {
	nameInitials,
	partnerReport,
	partnersWithMovement,
	type ReportReceipt,
} from "./partner-report.ts";

const terms = { hasInvoice: true, taxRateBps: 600, commissionRateBps: 4000 };

function receipt(
	partial: Partial<ReportReceipt> & { receiptId: string },
): ReportReceipt {
	return {
		date: "2027-03-10",
		amountCents: 10_000,
		entry: { id: "e1", date: "2027-03-10" },
		terms: { partnerId: "p1", ...terms },
		...partial,
	};
}

const materialEntry = (
	id: string,
	date: string,
	partnerId: string | null,
	cents: number,
) => ({
	id,
	date,
	partnerId,
	materialCents: cents,
});

describe("partnerReport", () => {
	it("takes commissions by receipt month, whatever the entry's month", () => {
		const report = partnerReport({
			partnerId: "p1",
			month: "2027-04",
			receipts: [
				receipt({ receiptId: "march", date: "2027-03-31" }),
				receipt({ receiptId: "april", date: "2027-04-01", amountCents: 20_000 }),
				receipt({ receiptId: "may", date: "2027-05-01" }),
			],
			entries: [],
		});
		expect(report.commissions).toEqual([
			{
				receiptId: "april",
				entryId: "e1",
				receiptDate: "2027-04-01",
				entryDate: "2027-03-10",
				receivedCents: 20_000,
				commissionRateBps: 4000,
				commissionCents: 8000,
			},
		]);
		expect(report.totalCents).toBe(8000);
	});

	it("follows the partner and the rate frozen on the receipt", () => {
		const receipts = [
			receipt({ receiptId: "mine" }),
			receipt({
				receiptId: "theirs",
				terms: { partnerId: "p2", ...terms, commissionRateBps: 2500 },
			}),
			receipt({ receiptId: "nobody", terms: { partnerId: null, ...terms } }),
		];
		const mine = partnerReport({
			partnerId: "p1",
			month: "2027-03",
			receipts,
			entries: [],
		});
		const theirs = partnerReport({
			partnerId: "p2",
			month: "2027-03",
			receipts,
			entries: [],
		});
		expect(mine.commissions.map((line) => line.receiptId)).toEqual(["mine"]);
		expect(theirs.commissions).toMatchObject([
			{ receiptId: "theirs", commissionRateBps: 2500, commissionCents: 2500 },
		]);
	});

	it("rounds each receipt on its own, not the month's sum", () => {
		// 33,33% of 0,10 is 0,0333 → 0,03 each; over the sum it would be 0,10.
		const third = { partnerId: "p1", ...terms, commissionRateBps: 3333 };
		const report = partnerReport({
			partnerId: "p1",
			month: "2027-03",
			receipts: ["a", "b", "c"].map((receiptId) =>
				receipt({ receiptId, amountCents: 10, terms: third }),
			),
			entries: [],
		});
		expect(report.commissions.map((line) => line.commissionCents)).toEqual([3, 3, 3]);
		expect(report.commissionTotalCents).toBe(9);
	});

	it("pays commission on what was received, even beyond the entry's amount", () => {
		const report = partnerReport({
			partnerId: "p1",
			month: "2027-03",
			receipts: [receipt({ receiptId: "over", amountCents: 50_000 })],
			entries: [],
		});
		expect(report.commissionTotalCents).toBe(20_000);
	});

	it("takes material by entry month and the entry's current partner", () => {
		const report = partnerReport({
			partnerId: "p1",
			month: "2027-03",
			receipts: [],
			entries: [
				materialEntry("late", "2027-03-20", "p1", 1500),
				materialEntry("early", "2027-03-02", "p1", 500),
				materialEntry("none", "2027-03-05", "p1", 0),
				materialEntry("other-partner", "2027-03-05", "p2", 700),
				materialEntry("other-month", "2027-04-01", "p1", 900),
				materialEntry("no-partner", "2027-03-05", null, 300),
			],
		});
		expect(report.materials).toEqual([
			{ entryId: "early", entryDate: "2027-03-02", materialCents: 500 },
			{ entryId: "late", entryDate: "2027-03-20", materialCents: 1500 },
		]);
		expect(report.materialTotalCents).toBe(2000);
	});

	it("totals exactly what the lines add up to", () => {
		const report = partnerReport({
			partnerId: "p1",
			month: "2027-03",
			receipts: [
				receipt({ receiptId: "b", date: "2027-03-12", amountCents: 33_333 }),
				receipt({ receiptId: "a", date: "2027-03-02", amountCents: 12_345 }),
			],
			entries: [materialEntry("e1", "2027-03-10", "p1", 4321)],
		});
		const commissions = report.commissions.reduce(
			(total, line) => total + line.commissionCents,
			0,
		);
		expect(report.commissions.map((line) => line.receiptId)).toEqual(["a", "b"]);
		expect(report.commissionTotalCents).toBe(commissions);
		expect(report.commissionTotalCents).toBe(4938 + 13_333);
		expect(report.totalCents).toBe(commissions + 4321);
	});

	it("is empty for a partner with nothing in the month", () => {
		const report = partnerReport({
			partnerId: "p9",
			month: "2027-03",
			receipts: [],
			entries: [],
		});
		expect(report).toMatchObject({ commissions: [], materials: [], totalCents: 0 });
	});
});

describe("partnersWithMovement", () => {
	it("lists who has a receipt or material in the month, once each", () => {
		const ids = partnersWithMovement({
			month: "2027-03",
			receipts: [
				receipt({ receiptId: "r1" }),
				receipt({ receiptId: "r2" }),
				receipt({
					receiptId: "r3",
					date: "2027-04-01",
					terms: { partnerId: "p4", ...terms },
				}),
				receipt({ receiptId: "r4", terms: { partnerId: null, ...terms } }),
			],
			entries: [
				materialEntry("e1", "2027-03-10", "p2", 100),
				materialEntry("e2", "2027-03-10", "p3", 0),
				materialEntry("e3", "2027-03-10", null, 100),
			],
		});
		expect(ids).toEqual(["p1", "p2"]);
	});
});

describe("nameInitials", () => {
	it("keeps one capital letter per word", () => {
		expect(nameInitials("Paciente Teste")).toBe("P. T.");
		expect(nameInitials("  ágata   de souza ")).toBe("Á. D. S.");
	});

	it("answers a dash for an empty name", () => {
		expect(nameInitials("   ")).toBe("—");
	});
});
