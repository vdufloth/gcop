import { describe, expect, it } from "vitest";
import type { NewExpenseFields } from "./-expense-fields.ts";
import { expensePlace, newExpenseDates } from "./-expense-place.ts";

const today = "2027-03-15";
const due = { month: "2027-03", basis: "due", today } as const;
const cash = { month: "2027-03", basis: "cash", today } as const;
const fields: NewExpenseFields = {
	description: "Aluguel Exemplo",
	categoryId: "c1",
	amountCents: 100,
	notes: "",
	dueDate: "2027-01-31",
	paidDate: null,
	repeats: false,
	endMonth: "",
};

describe("expensePlace", () => {
	it("goes by the due date, paid or not", () => {
		expect(expensePlace([{ dueDate: "2027-03-31", paidDate: "2027-02-01" }], due)).toBe(
			null,
		);
		expect(expensePlace([{ dueDate: "2027-04-10", paidDate: null }], due)).toEqual({
			month: "2027-04",
			joint: ", com vencimento em",
			basis: "due",
		});
	});

	it("goes by the payment in the cash view", () => {
		expect(
			expensePlace([{ dueDate: "2027-01-10", paidDate: "2027-03-02" }], cash),
		).toBe(null);
		expect(
			expensePlace([{ dueDate: "2027-03-10", paidDate: "2027-02-02" }], cash),
		).toEqual({ month: "2027-02", joint: ", com pagamento em", basis: "cash" });
		// Unpaid and due already: no month of the cash flow has it.
		expect(
			expensePlace([{ dueDate: "2027-03-20", paidDate: null }], cash),
		).toMatchObject({ month: "2027-03", basis: "due" });
	});
});

describe("newExpenseDates", () => {
	it("counts the month of a recurring one that is on the screen", () => {
		const repeating = { ...fields, repeats: true };
		expect(expensePlace(newExpenseDates(fields, due), due)?.month).toBe("2027-01");
		expect(newExpenseDates(repeating, due)).toEqual([
			{ dueDate: "2027-01-31", paidDate: null },
			{ dueDate: "2027-03-31", paidDate: null },
		]);
		expect(expensePlace(newExpenseDates(repeating, due), due)).toBe(null);
		const ended = { ...repeating, endMonth: "2027-02" };
		expect(expensePlace(newExpenseDates(ended, due), due)?.month).toBe("2027-01");
	});
});
