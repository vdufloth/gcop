import { describe, expect, it } from "vitest";
import {
	addCells,
	cashFlowMonth,
	expenseCells,
	receivableCells,
	runningTotal,
} from "./cash-flow.ts";

const MONTHS = ["2027-02", "2027-03", "2027-04"];

describe("cashFlowMonth", () => {
	it("is the month paid, or the due month when ahead and unpaid", () => {
		const paid = {
			categoryId: "c",
			amountCents: 1,
			dueDate: "2027-03-10",
			paidDate: "2027-04-02",
		};
		expect(cashFlowMonth(paid, "2027-03")).toBe("2027-04");
		const ahead = { ...paid, dueDate: "2027-05-10", paidDate: null };
		expect(cashFlowMonth(ahead, "2027-03")).toBe("2027-05");
		const now = { ...paid, dueDate: "2027-03-20", paidDate: null };
		expect(cashFlowMonth(now, "2027-03")).toBeNull();
	});
});

describe("expenseCells", () => {
	it("puts paid ones in the month paid, future ones in the due month, the rest as unpaid", () => {
		const cells = expenseCells(
			[
				{
					categoryId: "rent",
					amountCents: 100,
					dueDate: "2027-02-10",
					paidDate: "2027-03-01",
				},
				{ categoryId: "rent", amountCents: 200, dueDate: "2027-04-10", paidDate: null },
				{ categoryId: "tax", amountCents: 50, dueDate: "2027-03-20", paidDate: null },
				{ categoryId: "tax", amountCents: 70, dueDate: "2027-02-20", paidDate: null },
				// Paid outside the year shown: not here.
				{
					categoryId: "tax",
					amountCents: 9,
					dueDate: "2027-02-20",
					paidDate: "2027-01-31",
				},
			],
			MONTHS,
			"2027-03",
		);
		expect(Object.fromEntries(cells.byCategory)).toEqual({ rent: [0, 100, 200] });
		expect(cells.unpaid).toEqual([70, 50, 0]);
	});
});

describe("addCells and runningTotal", () => {
	it("add by column and keep a running total", () => {
		expect(
			addCells(
				[
					[1, 2],
					[10, 20],
				],
				2,
			),
		).toEqual([11, 22]);
		expect(addCells([], 2)).toEqual([0, 0]);
		expect(runningTotal([5, -10, 20])).toEqual([5, -5, 15]);
	});
});

describe("receivableCells", () => {
	const YEAR = Array.from(
		{ length: 12 },
		(_, at) => `2027-${String(at + 1).padStart(2, "0")}`,
	);
	const charges = [
		{ date: "2025-11-30", amountCents: 1 },
		{ date: "2027-01-20", amountCents: 20 },
		{ date: "2027-03-31", amountCents: 300 },
		{ date: "2027-05-01", amountCents: 4000 },
		{ date: "2028-01-01", amountCents: 50_000 },
	];

	it("puts what is past in the current month and what is ahead in its own", () => {
		expect(receivableCells(charges, YEAR, "2027-03")).toEqual([
			0, 0, 321, 0, 4000, 0, 0, 0, 0, 0, 0, 0,
		]);
	});

	it("leaves out what falls in another year than the one shown", () => {
		expect(receivableCells(charges, YEAR, "2028-02")).toEqual(YEAR.map(() => 0));
	});
});
