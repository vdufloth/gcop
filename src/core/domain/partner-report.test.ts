import { describe, expect, it } from "vitest";
import { nameInitials, partnerReport, type ReportReceipt } from "./partner-report.ts";

const terms = { hasInvoice: true, taxRateBps: 600, commissionRateBps: 4000 };

function receipt(
	partial: Partial<ReportReceipt> & { receiptId: string },
): ReportReceipt {
	return {
		date: "2027-03-10",
		amountCents: 10_000,
		appointment: { id: "e1", date: "2027-03-10" },
		terms: { partnerId: "p1", ...terms },
		...partial,
	};
}

const materialAppointment = (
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
	it("gives other revenue a line without an appointment", () => {
		const report = partnerReport({
			partnerId: "p1",
			month: "2027-03",
			receipts: [receipt({ receiptId: "other", appointment: null })],
			appointments: [],
		});
		expect(report.commissions).toMatchObject([
			{ appointmentId: null, appointmentDate: null, commissionCents: 4000 },
		]);
	});

	it("takes commissions by receipt month, whatever the appointment's month", () => {
		const report = partnerReport({
			partnerId: "p1",
			month: "2027-04",
			receipts: [
				receipt({ receiptId: "march", date: "2027-03-31" }),
				receipt({ receiptId: "april", date: "2027-04-01", amountCents: 20_000 }),
				receipt({ receiptId: "may", date: "2027-05-01" }),
			],
			appointments: [],
		});
		expect(report.commissions).toEqual([
			{
				receiptId: "april",
				appointmentId: "e1",
				receiptDate: "2027-04-01",
				appointmentDate: "2027-03-10",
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
			appointments: [],
		});
		const theirs = partnerReport({
			partnerId: "p2",
			month: "2027-03",
			receipts,
			appointments: [],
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
			appointments: [],
		});
		expect(report.commissions.map((line) => line.commissionCents)).toEqual([3, 3, 3]);
		expect(report.commissionTotalCents).toBe(9);
	});

	it("pays commission on what was received, even beyond the appointment's amount", () => {
		const report = partnerReport({
			partnerId: "p1",
			month: "2027-03",
			receipts: [receipt({ receiptId: "over", amountCents: 50_000 })],
			appointments: [],
		});
		expect(report.commissionTotalCents).toBe(20_000);
	});

	it("takes material by appointment month and the appointment's current partner", () => {
		const report = partnerReport({
			partnerId: "p1",
			month: "2027-03",
			receipts: [],
			appointments: [
				materialAppointment("late", "2027-03-20", "p1", 1500),
				materialAppointment("early", "2027-03-02", "p1", 500),
				materialAppointment("none", "2027-03-05", "p1", 0),
				materialAppointment("other-partner", "2027-03-05", "p2", 700),
				materialAppointment("other-month", "2027-04-01", "p1", 900),
				materialAppointment("no-partner", "2027-03-05", null, 300),
			],
		});
		expect(report.materials).toEqual([
			{
				appointmentId: "early",
				appointmentDate: "2027-03-02",
				materialCents: 500,
			},
			{
				appointmentId: "late",
				appointmentDate: "2027-03-20",
				materialCents: 1500,
			},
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
			appointments: [materialAppointment("e1", "2027-03-10", "p1", 4321)],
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
			appointments: [],
		});
		expect(report).toMatchObject({ commissions: [], materials: [], totalCents: 0 });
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
