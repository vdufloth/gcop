import { describe, expect, it } from "vitest";
import { partnerReport } from "./partner-report.ts";
import { monthlySummary } from "./summary.ts";
import {
	type PartnerTransfer,
	partnerTransfers,
	sumTransfers,
	transferLine,
	transferRows,
	transferTotal,
} from "./transfers.ts";

const terms = { hasInvoice: false, taxRateBps: 0, commissionRateBps: 4000 };
const month = "2027-03";

/*
 * A month with everything that has ever made two screens disagree: a partner
 * change (the receipt keeps the old partner, the material follows the new
 * one), an inactive partner that only lives in a receipt's snapshot, a receipt
 * at 0%, material with a partner and material on an appointment without partner.
 */
const receipts = [
	{
		receiptId: "r1",
		date: "2027-03-05",
		amountCents: 20_000,
		terms: { partnerId: "old", ...terms },
	},
	{
		receiptId: "r2",
		date: "2027-03-06",
		amountCents: 10_000,
		terms: { partnerId: "new", ...terms },
	},
	{
		receiptId: "r3",
		date: "2027-03-07",
		amountCents: 3333,
		terms: { partnerId: "gone", ...terms, commissionRateBps: 3333 },
	},
	{
		receiptId: "r4",
		date: "2027-03-08",
		amountCents: 5000,
		terms: { partnerId: "free", ...terms, commissionRateBps: 0 },
	},
	{
		receiptId: "r5",
		date: "2027-03-09",
		amountCents: 7000,
		terms: { partnerId: null, ...terms, commissionRateBps: 0 },
	},
	{
		receiptId: "r6",
		date: "2027-04-01",
		amountCents: 9000,
		terms: { partnerId: "old", ...terms },
	},
].map((receipt) => ({
	...receipt,
	appointment: { id: "e1", date: "2027-03-01", kind: "appointment" as const },
}));
const appointments = [
	{ id: "e1", date: "2027-03-01", partnerId: "new", materialCents: 1500 },
	{ id: "e2", date: "2027-03-02", partnerId: null, materialCents: 2500 },
	{ id: "e3", date: "2027-03-03", partnerId: "old", materialCents: 0 },
	{ id: "e4", date: "2027-02-28", partnerId: "old", materialCents: 999 },
].map((appointment) => ({
	...appointment,
	amountCents: 50_000,
	receivedCents: 0,
}));

const partners = [
	{ id: "free", name: "Parceira 0%", active: true },
	{ id: "gone", name: "Parceira Inativa", active: false },
	{ id: "idle", name: "Parceira Parada", active: true },
	{ id: "left", name: "Parceira Antiga Inativa", active: false },
	{ id: "new", name: "Parceira Nova", active: true },
	{ id: "old", name: "Parceira Velha", active: true },
];

const line = (
	partnerId: string | null,
	commissionCents: number,
	materialCents: number,
): PartnerTransfer => ({
	partnerId,
	commissionCents,
	materialCents,
	transferCents: commissionCents + materialCents,
});

describe("partnerTransfers", () => {
	const transfers = partnerTransfers({ month, appointments, receipts });

	it("gives a line to every partner with movement, and one to what has no partner", () => {
		expect(transfers).toEqual([
			line("old", 8000, 0),
			line("new", 4000, 1500),
			// 33,33 × 33,33% = 11,108889 → 11,11
			line("gone", 1111, 0),
			line("free", 0, 0),
			line(null, 0, 2500),
		]);
	});

	it("adds up to the month's commissions plus material, unassigned line included", () => {
		const summary = monthlySummary({
			month,
			appointments,
			receipts,
			invoices: [],
			expensesCents: 0,
		});
		expect(transferTotal(transfers)).toBe(13_111 + 4000);
		expect(transferTotal(transfers)).toBe(
			summary.commissionCents + summary.materialCents,
		);
		expect(summary.transferTotalCents).toBe(transferTotal(transfers));
		expect(summary.partners).toEqual(transfers);
	});

	it("leaves the line without partner out when it has no amount", () => {
		const none = partnerTransfers({ month: "2027-04", appointments, receipts });
		expect(none).toEqual([line("old", 3600, 0)]);
	});

	it("is each partner's report total", () => {
		for (const partner of partners) {
			const report = partnerReport({
				partnerId: partner.id,
				month,
				receipts,
				appointments,
			});
			expect(report.totalCents).toBe(transferLine(transfers, partner.id).transferCents);
		}
	});
});

describe("transferRows", () => {
	const transfers = partnerTransfers({ month, appointments, receipts });
	const rows = transferRows(partners, transfers);

	it("lists who has a line or is active, in the given order, the unassigned line last", () => {
		expect(rows.map((row) => row.partner?.name ?? "Sem parceiro")).toEqual([
			"Parceira 0%",
			"Parceira Inativa",
			"Parceira Parada",
			"Parceira Nova",
			"Parceira Velha",
			"Sem parceiro",
		]);
	});

	it("keeps every figure of the lines, and zeros for an idle active partner", () => {
		for (const row of rows) {
			const { partner: _partner, ...figures } = row;
			expect(figures).toEqual(transferLine(transfers, row.partnerId));
		}
		expect(transferTotal(rows)).toBe(transferTotal(transfers));
		expect(rows.find((row) => row.partnerId === "idle")?.transferCents).toBe(0);
	});

	it("has no unassigned row when nothing is unassigned", () => {
		expect(transferRows(partners, []).map((row) => row.partnerId)).toEqual([
			"free",
			"idle",
			"new",
			"old",
		]);
	});
});

describe("sumTransfers", () => {
	it("adds lines partner by partner", () => {
		const total = sumTransfers([
			[line("p1", 100, 10), line(null, 0, 5)],
			[line("p1", 50, 0), line("p2", 7, 0)],
		]);
		expect(total).toEqual([line("p1", 150, 10), line(null, 0, 5), line("p2", 7, 0)]);
	});
});
