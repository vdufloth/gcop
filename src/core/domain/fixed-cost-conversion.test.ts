import { describe, expect, it } from "vitest";
import { addMonths, monthOf, type YearMonth } from "./dates.ts";
import { type FixedCost, totalFixedCosts } from "./fixed-cost.ts";
import { convertFixedCosts, type LegacyFixedCost } from "./fixed-cost-conversion.ts";

function cost(fields: Partial<LegacyFixedCost> & { id: string }): LegacyFixedCost {
	return {
		description: `Custo ${fields.id}`,
		category: null,
		defaultCents: null,
		activeFrom: null,
		activeUntil: null,
		overrides: new Map(),
		...fields,
	};
}

const OPTIONS = { currentMonth: "2026-12", horizon: "2027-12", openStart: "2026-01" };

const COSTS: LegacyFixedCost[] = [
	cost({
		id: "rent",
		category: "aluguel e condominio",
		defaultCents: 100_000,
		activeFrom: "2026-01",
		overrides: new Map([["2026-03", 120_000]]),
	}),
	// Split by a change of amount: the old period ended, the successor goes on.
	cost({
		id: "phone-old",
		category: "Telefone",
		defaultCents: 5000,
		activeFrom: "2026-01",
		activeUntil: "2026-06",
	}),
	cost({
		id: "phone-new",
		category: "telefone",
		defaultCents: 6000,
		activeFrom: "2026-07",
	}),
	// Only typed months; zero is no expense.
	cost({
		id: "extra",
		overrides: new Map([
			["2026-05", 3000],
			["2026-08", 0],
		]),
	}),
	// Ended before now: no recurring expense.
	cost({
		id: "course",
		defaultCents: 2000,
		activeFrom: "2026-02",
		activeUntil: "2026-04",
	}),
	// Starts ahead: recurring.
	cost({ id: "later", defaultCents: 1500, activeFrom: "2027-02" }),
	// No first month: counted "since always", now from `openStart`.
	cost({ id: "open", defaultCents: 700 }),
];

function totalOf(
	expenses: { month: YearMonth; amountCents: number }[],
	month: YearMonth,
): number {
	return expenses
		.filter((expense) => expense.month === month)
		.reduce((sum, expense) => sum + expense.amountCents, 0);
}

describe("convertFixedCosts", () => {
	const converted = convertFixedCosts(COSTS, OPTIONS);

	it("keeps the total of every month, January 2026 to the horizon", () => {
		for (
			let month: YearMonth = "2026-01";
			month <= "2027-12";
			month = addMonths(month, 1)
		) {
			expect(totalOf(converted.expenses, month), month).toBe(
				totalFixedCosts(COSTS as FixedCost[], month),
			);
		}
	});

	it("dates each expense on the last day of its month, paid then when the month is past", () => {
		const rent = converted.expenses.filter((expense) => expense.sourceId === "rent");
		expect(rent[2]).toMatchObject({
			month: "2026-03",
			amountCents: 120_000,
			dueDate: "2026-03-31",
			paidDate: "2026-03-31",
		});
		expect(rent.find((expense) => expense.month === "2026-12")?.paidDate).toBeNull();
		expect(rent.every((expense) => monthOf(expense.dueDate) === expense.month)).toBe(
			true,
		);
	});

	it("makes a recurring expense of what still counts now or later", () => {
		expect(converted.series.map((series) => series.sourceId)).toEqual([
			"rent",
			"phone-new",
			"later",
			"open",
		]);
		expect(converted.series[0]).toMatchObject({
			amountCents: 100_000,
			dueDay: 31,
			startMonth: "2026-01",
			endMonth: null,
			generatedUntil: "2027-12",
		});
		const extra = converted.expenses.filter((expense) => expense.sourceId === "extra");
		expect(extra.map((expense) => [expense.month, expense.inSeries])).toEqual([
			["2026-05", false],
		]);
	});

	it("names each category once, reusing a default one of the same name", () => {
		expect(converted.categories).toEqual([
			"Aluguel e condomínio",
			"Telefone",
			"Outras despesas",
		]);
		const phones = converted.expenses.filter((expense) =>
			expense.sourceId.startsWith("phone"),
		);
		expect(new Set(phones.map((expense) => expense.category))).toEqual(
			new Set(["Telefone"]),
		);
	});
});
