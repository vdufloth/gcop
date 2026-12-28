import { describe, expect, it } from "vitest";
import { monthlySummary } from "../../../core/domain/summary.ts";
import {
	gridRows,
	hasOnlyExpenses,
	hasOverpayment,
	isQuietMonth,
	monthCardGroups,
	statementColumns,
	totalsLabel,
} from "./-columns.ts";

const terms = { commissionRateBps: 4000 };
const march = monthlySummary({
	month: "2027-03",
	appointments: [
		{
			date: "2027-03-10",
			partnerId: "p1",
			amountCents: 40_000,
			materialCents: 5000,
			receivedCents: 20_000,
		},
		{
			date: "2027-03-12",
			partnerId: null,
			amountCents: 10_000,
			materialCents: 700,
			receivedCents: 0,
		},
	],
	receipts: [
		{ date: "2027-03-10", amountCents: 20_000, terms: { partnerId: "p1", ...terms } },
	],
	invoices: [{ issueDate: "2027-03-31", amountCents: 30_000, taxRateBps: 600 }],
	expensesCents: 3000,
});

describe("statementColumns", () => {
	it("lists the spreadsheet's columns with one transfer column per partner", () => {
		const columns = statementColumns([
			{ partnerId: "p1", name: "Parceira A" },
			{ partnerId: "p2", name: "Parceira B" },
			{ partnerId: null, name: null },
		]);
		expect(columns.map((column) => [column.label, column.value(march)])).toEqual([
			["Atendimentos", 2],
			["Valor dos atendimentos", 50_000],
			["Faturamento", 30_000],
			["Recebido", 20_000],
			["Imposto", 1800],
			["Comissões", 8000],
			["Material", 5700],
			["Repasse Parceira A", 13_000],
			["Repasse Parceira B", 0],
			["Repasse sem parceiro", 700],
			["Lucro antes das despesas", 4500],
			["Despesas", 3000],
			["Lucro líquido", 1500],
			["Em aberto", 30_000],
		]);
		// The transfer columns add up to commissions plus material.
		expect(13_000 + 0 + 700).toBe(march.commissionCents + march.materialCents);
		expect(columns.filter((column) => column.count)).toHaveLength(1);
	});

	it("adds “Pago a mais” last, only when asked (a year with an overpayment)", () => {
		const overpaid = { ...march, overpaidCents: 2500 };
		const columns = statementColumns([], { overpaid: true });
		expect(columns.at(-1)?.label).toBe("Pago a mais");
		expect(columns.at(-1)?.value(overpaid)).toBe(2500);
		expect(statementColumns([]).map((column) => column.label)).not.toContain(
			"Pago a mais",
		);
	});
});

describe("hasOverpayment", () => {
	it("tells whether some month received more than an appointment's amount", () => {
		expect(hasOverpayment({ months: [{ ...march, forecast: false }] })).toBe(false);
		expect(
			hasOverpayment({ months: [{ ...march, overpaidCents: 1, forecast: false }] }),
		).toBe(true);
	});
});

describe("isQuietMonth", () => {
	const empty = monthlySummary({
		month: "2027-04",
		appointments: [],
		receipts: [],
		invoices: [],
		expensesCents: 0,
	});

	it("is true only when the month has nothing", () => {
		expect(isQuietMonth(empty)).toBe(true);
		expect(isQuietMonth(march)).toBe(false);
		expect(isQuietMonth({ ...empty, expensesCents: 1 })).toBe(false);
		expect(isQuietMonth({ ...empty, invoicedCents: 1 })).toBe(false);
	});
});

describe("hasOnlyExpenses", () => {
	const rent = monthlySummary({
		month: "2027-04",
		appointments: [],
		receipts: [],
		invoices: [],
		expensesCents: 1000,
	});

	it("is true only in a month ahead with expenses and nothing else", () => {
		expect(hasOnlyExpenses({ ...rent, forecast: true })).toBe(true);
		expect(hasOnlyExpenses({ ...rent, forecast: false })).toBe(false);
		expect(hasOnlyExpenses({ ...rent, forecast: true, expensesCents: 0 })).toBe(false);
		expect(hasOnlyExpenses({ ...march, forecast: true })).toBe(false);
	});
});

describe("totalsLabel", () => {
	it("says up to which month a running year adds", () => {
		expect(totalsLabel({ year: 2027, totalsThrough: "2027-03" })).toBe(
			"2027 até março",
		);
	});

	it("is just the year once the year is over, or when nothing is added", () => {
		expect(totalsLabel({ year: 2026, totalsThrough: "2026-12" })).toBe("2026");
		expect(totalsLabel({ year: 2028, totalsThrough: null })).toBe("2028");
	});
});

describe("monthCardGroups", () => {
	const monthsOf = (year: number, currentMonth: string) =>
		Array.from({ length: 12 }, (_, index) => {
			const month = `${year}-${String(index + 1).padStart(2, "0")}`;
			return { ...march, month, forecast: month > currentMonth };
		});
	const names = (months: { month: string }[]) =>
		months.map((each) => each.month.slice(5));

	it("puts the current month first and the forecasts apart in the running year", () => {
		const currentMonth = "2027-03";
		const groups = monthCardGroups({
			year: 2027,
			currentMonth,
			months: monthsOf(2027, currentMonth),
		});
		expect(names(groups.realized)).toEqual(["03", "02", "01"]);
		expect(names(groups.forecast)).toEqual([
			"04",
			"05",
			"06",
			"07",
			"08",
			"09",
			"10",
			"11",
			"12",
		]);
	});

	it("keeps January first in a past year and forecasts all of a future one", () => {
		const currentMonth = "2027-03";
		const past = monthCardGroups({
			year: 2026,
			currentMonth,
			months: monthsOf(2026, currentMonth),
		});
		expect(names(past.realized).slice(0, 2)).toEqual(["01", "02"]);
		expect(past.forecast).toEqual([]);
		const future = monthCardGroups({
			year: 2028,
			currentMonth,
			months: monthsOf(2028, currentMonth),
		});
		expect(future.realized).toEqual([]);
		expect(future.forecast).toHaveLength(12);
	});
});

describe("gridRows", () => {
	it("puts the month's headline figures first and keeps every other column as details", () => {
		const columns = statementColumns([{ partnerId: "p1", name: "Parceira A" }], {
			overpaid: true,
		});
		const { headlines, details } = gridRows(columns);
		expect(headlines.map((row) => row.label)).toEqual([
			"Faturamento",
			"Recebido",
			"Em aberto",
			"Lucro líquido",
		]);
		expect(details.map((row) => row.label)).toEqual([
			"Atendimentos",
			"Valor dos atendimentos",
			"Imposto",
			"Comissões",
			"Material",
			"Repasse Parceira A",
			"Lucro antes das despesas",
			"Despesas",
			"Pago a mais",
		]);
		expect(headlines.length + details.length).toBe(columns.length);
	});
});
