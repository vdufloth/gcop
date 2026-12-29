import { describe, expect, it } from "vitest";
import type { Cents } from "./money.ts";
import {
	type CashTransferPayment,
	type MonthTransfers,
	pastTransfers,
	transferCells,
	transferDueDate,
	transferSettlement,
} from "./transfer-payment.ts";

const TODAY = "2027-03-15";

describe("transferDueDate", () => {
	it("is a day of the month after, or its last day when it is shorter", () => {
		expect(transferDueDate("2027-03", 10)).toBe("2027-04-10");
		expect(transferDueDate("2027-12", 10)).toBe("2028-01-10");
		expect(transferDueDate("2027-01", 31)).toBe("2027-02-28");
		expect(transferDueDate("2028-01", 30)).toBe("2028-02-29");
		expect(transferDueDate("2027-03", 31)).toBe("2027-04-30");
	});
});

describe("transferSettlement", () => {
	const settle = (
		totalCents: Cents,
		paidCents: Cents | null,
		{ dueDay = 10, today = TODAY } = {},
	) =>
		transferSettlement({
			month: "2027-02",
			totalCents,
			payment:
				paidCents === null ? null : { paidDate: "2027-03-10", amountCents: paidCents },
			dueDay,
			today,
		});

	it("is due until the end of the due date, and late the day after", () => {
		const due = { status: "due", daysLate: 0, missingCents: 5000 };
		expect(settle(5000, null, { today: "2027-03-09" })).toMatchObject(due);
		expect(settle(5000, null, { today: "2027-03-10" })).toMatchObject(due);
		expect(settle(5000, null, { today: "2027-03-11" })).toMatchObject({
			status: "overdue",
			daysLate: 1,
		});
		expect(settle(5000, null)).toEqual({
			status: "overdue",
			dueDate: "2027-03-10",
			daysLate: 5,
			missingCents: 5000,
			excessCents: 0,
		});
	});

	it("tells a payment that is the total from one short or beyond it", () => {
		const even = { missingCents: 0, excessCents: 0, daysLate: 0 };
		expect(settle(5000, 5000)).toMatchObject({ status: "paid", ...even });
		expect(settle(5000, 4999)).toMatchObject({
			...even,
			status: "underpaid",
			missingCents: 1,
		});
		expect(settle(5000, 5001)).toMatchObject({
			...even,
			status: "overpaid",
			excessCents: 1,
		});
	});

	it("asks for nothing in a month without a transfer, unless something was paid", () => {
		expect(settle(0, null)).toMatchObject({ status: "none", missingCents: 0 });
		expect(settle(0, 300)).toMatchObject({ status: "overpaid", excessCents: 300 });
	});
});

const row = (
	partnerId: string | null,
	commissionCents: Cents,
	materialCents: Cents = 0,
) => ({
	partnerId,
	commissionCents,
	materialCents,
	transferCents: commissionCents + materialCents,
});

const pay = (
	partnerId: string,
	month: string,
	paidDate: string,
	amountCents: Cents,
): CashTransferPayment => ({ partnerId, month, paidDate, amountCents });

describe("transferCells", () => {
	const months = ["2027-01", "2027-02", "2027-03"];
	const transfers: MonthTransfers[] = [
		{ month: "2026-12", partners: [row("a", 700, 50)] },
		{ month: "2027-01", partners: [row("a", 1000, 200), row("b", 300)] },
		{ month: "2027-02", partners: [row("a", 400), row(null, 0, 90)] },
		{ month: "2027-03", partners: [row("b", 80, 20)] },
	];
	const cellsOf = (payments: CashTransferPayment[]) =>
		transferCells({ months, transfers, payments });

	it("without payments, leaves every transfer in the month it is of", () => {
		expect(cellsOf([])).toEqual({
			paid: [0, 0, 0],
			commission: [1300, 400, 80],
			material: [200, 0, 20],
			unassigned: [0, 90, 0],
			missing: [0, 0, 0],
			missingAfterCents: 0,
		});
	});

	it("moves a paid transfer whole to the month of the payment", () => {
		expect(cellsOf([pay("a", "2027-01", "2027-02-10", 1200)])).toEqual({
			paid: [0, 1200, 0],
			commission: [300, 400, 80],
			material: [0, 0, 20],
			unassigned: [0, 90, 0],
			missing: [0, 0, 0],
			missingAfterCents: 0,
		});
	});

	it("tells what a short payment lacks once, in the month it fell due", () => {
		const cells = cellsOf([pay("a", "2027-01", "2027-03-02", 900)]);
		expect(cells.paid).toEqual([0, 0, 900]);
		expect(cells.missing).toEqual([0, 300, 0]);
		expect(cells.commission).toEqual([300, 400, 80]);
		expect(cells.material).toEqual([0, 0, 20]);
		expect(cells.missingAfterCents).toBe(0);
	});

	it("counts what was really paid when it is beyond the total", () => {
		const cells = cellsOf([pay("b", "2027-01", "2027-01-31", 500)]);
		expect(cells.paid).toEqual([500, 0, 0]);
		expect(cells.missing).toEqual([0, 0, 0]);
	});

	it("crosses the year: December paid in January, and paid outside the year", () => {
		const cells = cellsOf([
			pay("a", "2026-12", "2027-01-10", 700),
			pay("b", "2027-03", "2028-01-05", 100),
		]);
		expect(cells.paid).toEqual([700, 0, 0]);
		expect(cells.missing).toEqual([50, 0, 0]);
		expect(cells.commission).toEqual([1300, 400, 0]);
		expect(cells.material).toEqual([200, 0, 0]);
	});

	it("tells what the last month lacks, which falls due after the months shown", () => {
		const cells = cellsOf([pay("b", "2027-03", "2027-03-31", 70)]);
		expect(cells.paid).toEqual([0, 0, 70]);
		expect(cells.missing).toEqual([0, 0, 0]);
		expect(cells.missingAfterCents).toBe(30);
	});
});

describe("pastTransfers", () => {
	const transfers: MonthTransfers[] = [
		{ month: "2027-01", partners: [row("a", 1000, 200), row("b", 0), row(null, 0, 9)] },
		{ month: "2027-02", partners: [row("a", 400)] },
		{ month: "2027-03", partners: [row("a", 80)] },
	];

	it("pays each total on its due date, up to the ones due today", () => {
		expect(pastTransfers(transfers, 10, "2027-03-10")).toEqual([
			pay("a", "2027-01", "2027-02-10", 1200),
			pay("a", "2027-02", "2027-03-10", 400),
		]);
		expect(pastTransfers(transfers, 10, "2027-03-09")).toHaveLength(1);
	});
});
