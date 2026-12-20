import { describe, expect, it } from "vitest";
import { monthlySummary } from "../../../core/domain/summary.ts";
import { isQuietMonth, statementColumns } from "./-columns.ts";

const terms = { hasInvoice: true, taxRateBps: 600, commissionRateBps: 4000 };
const march = monthlySummary({
	month: "2027-03",
	entries: [
		{
			id: "e1",
			kind: "appointment",
			date: "2027-03-10",
			partnerId: "p1",
			amountCents: 40_000,
			materialCents: 5000,
			receivedCents: 20_000,
			...terms,
		},
	],
	receipts: [
		{ date: "2027-03-10", amountCents: 20_000, terms: { partnerId: "p1", ...terms } },
	],
	fixedCostsCents: 3000,
});

describe("statementColumns", () => {
	it("lists the spreadsheet's columns with one transfer column per partner", () => {
		const columns = statementColumns([
			{ partnerId: "p1", name: "Parceira A" },
			{ partnerId: "p2", name: "Parceira B" },
		]);
		expect(columns.map((column) => [column.label, column.value(march)])).toEqual([
			["Lançamentos", 1],
			["Faturamento", 40_000],
			["Recebido", 20_000],
			["Imposto", 1200],
			["Comissões", 8000],
			["Material", 5000],
			["Repasse Parceira A", 13_000],
			["Repasse Parceira B", 0],
			["Lucro antes dos custos fixos", 5800],
			["Custos fixos", 3000],
			["Lucro líquido", 2800],
			["Em aberto", 20_000],
		]);
		expect(columns.filter((column) => column.count)).toHaveLength(1);
	});
});

describe("isQuietMonth", () => {
	const empty = monthlySummary({
		month: "2027-04",
		entries: [],
		receipts: [],
		fixedCostsCents: 0,
	});

	it("is true only when the month has nothing", () => {
		expect(isQuietMonth(empty)).toBe(true);
		expect(isQuietMonth(march)).toBe(false);
		expect(isQuietMonth({ ...empty, fixedCostsCents: 1 })).toBe(false);
	});
});
