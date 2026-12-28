import { describe, expect, it } from "vitest";
import { dayOf, readExpenseFields, seriesDueDay } from "./-expense-fields.ts";

function form(values: Record<string, string>): FormData {
	const data = new FormData();
	for (const [name, value] of Object.entries(values)) data.set(name, value);
	return data;
}

const filled = {
	description: "Aluguel",
	categoryId: "cat-1",
	amount: "1.500,00",
	dueDate: "2027-03-10",
	notes: "",
};

describe("readExpenseFields", () => {
	it("reads a one-off expense", () => {
		expect(readExpenseFields(form(filled))).toEqual({
			fields: {
				description: "Aluguel",
				categoryId: "cat-1",
				amountCents: 150_000,
				dueDate: "2027-03-10",
				notes: "",
				repeats: false,
				endMonth: "",
				paidDate: null,
			},
		});
	});

	it("reads a recurring, already paid expense", () => {
		const read = readExpenseFields(
			form({
				...filled,
				repeats: "on",
				endMonth: "2027-12",
				paid: "on",
				paidDate: "2027-03-09",
			}),
		);
		expect(read).toMatchObject({
			fields: { repeats: true, endMonth: "2027-12", paidDate: "2027-03-09" },
		});
	});

	it("says what is wrong with every field at once", () => {
		const blank = {
			description: " ",
			categoryId: "",
			amount: "",
			dueDate: "",
			paid: "on",
		};
		expect(readExpenseFields(form({ ...filled, ...blank }))).toEqual({
			problems: {
				"expense-description": "Informe a descrição.",
				"expense-category": "Escolha a categoria.",
				"expense-amount": "Informe o valor.",
				"expense-due": "Informe o vencimento.",
				"expense-paid": "Informe a data do pagamento.",
			},
		});
	});

	it("tells an amount that is not one from a blank one", () => {
		expect(readExpenseFields(form({ ...filled, amount: "abc" }))).toEqual({
			problems: { "expense-amount": "Valor inválido. Use um número como 150,00." },
		});
	});

	it("refuses an end before the first month", () => {
		const read = readExpenseFields(
			form({ ...filled, repeats: "on", endMonth: "2027-02" }),
		);
		expect(read).toEqual({
			problems: {
				"expense-end": "O último mês não pode ser anterior ao do vencimento.",
			},
		});
	});
});

describe("dayOf", () => {
	it("is the day of the month", () => {
		expect(dayOf("2027-03-09")).toBe(9);
	});
});

describe("seriesDueDay", () => {
	const april = { dueDate: "2027-04-30", series: { dueDay: 31 } };

	it("keeps the series' day when the date was not changed", () => {
		expect(seriesDueDay(april, "2027-04-30")).toBe(31);
	});

	it("takes the day typed when it changed, or for a one-off expense", () => {
		expect(seriesDueDay(april, "2027-04-25")).toBe(25);
		expect(seriesDueDay({ dueDate: "2027-04-30", series: null }, "2027-04-30")).toBe(
			30,
		);
	});
});
