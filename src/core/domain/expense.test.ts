import { describe, expect, it } from "vitest";
import { expenseStatus, resultExpensesIn } from "./expense.ts";

describe("expenseStatus", () => {
	it("is paid with a paid date, whatever the due date", () => {
		expect(
			expenseStatus({ dueDate: "2027-01-10", paidDate: "2027-03-01" }, "2027-03-15"),
		).toBe("paid");
	});

	it("is overdue unpaid before today, due from today on", () => {
		expect(expenseStatus({ dueDate: "2027-03-14", paidDate: null }, "2027-03-15")).toBe(
			"overdue",
		);
		expect(expenseStatus({ dueDate: "2027-03-15", paidDate: null }, "2027-03-15")).toBe(
			"due",
		);
	});
});

describe("resultExpensesIn", () => {
	const kinds: Record<string, "result" | "cash_only"> = {
		rent: "result",
		tax: "cash_only",
	};
	const kindOf = (id: string) => kinds[id];
	const expenses = [
		{ categoryId: "rent", amountCents: 100_000, dueDate: "2027-03-10", paidDate: null },
		{
			categoryId: "rent",
			amountCents: 5000,
			dueDate: "2027-03-31",
			paidDate: "2027-04-02",
		},
		{ categoryId: "tax", amountCents: 9999, dueDate: "2027-03-20", paidDate: null },
		{ categoryId: "rent", amountCents: 7000, dueDate: "2027-04-01", paidDate: null },
		{ categoryId: "unknown", amountCents: 1, dueDate: "2027-03-01", paidDate: null },
	];

	it("adds what is due in the month, paid or not, leaving out cash-only groups", () => {
		expect(resultExpensesIn(expenses, "2027-03", kindOf)).toBe(100_000 + 5000 + 1);
		expect(resultExpensesIn(expenses, "2027-04", kindOf)).toBe(7000);
	});
});
