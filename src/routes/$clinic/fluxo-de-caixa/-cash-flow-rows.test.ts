import { describe, expect, it } from "vitest";
import type { CashFlowYear } from "../../../core/use-cases/cash-flow.ts";
import { displayRows } from "./-cash-flow-rows.ts";

const cells = (value: number) => Array.from({ length: 12 }, () => value);
const line = (id: string, label: string, value: number) => ({
	id,
	label,
	cells: cells(value),
	totalCents: value * 12,
});

const FLOW = {
	year: 2027,
	inflows: line("inflows", "Recebimentos", 10),
	byMethod: [line("pix", "Pix", 10)],
	transfers: {
		...line("transfers", "Repasses a parceiros", 4),
		kind: "result",
		categories: [line("commission", "Comissões", 4)],
	},
	groups: [
		{
			...line("g1", "Ocupação", 3),
			kind: "result",
			categories: [line("c1", "Aluguel", 3)],
		},
	],
	outflows: line("outflows", "Saídas", 7),
	balance: line("balance", "Saldo do mês", 3),
	cumulative: cells(3),
	unpaid: line("unpaid", "Ainda a pagar", 0),
	taxReference: line("tax", "Imposto calculado", 1),
} as unknown as CashFlowYear;

describe("displayRows", () => {
	it("closes the groups by group, opening the chosen ones", () => {
		const rows = displayRows(FLOW, "groups", new Set(["g1"]));
		expect(rows.map((row) => [row.label, row.style])).toEqual([
			["Entradas", "section"],
			["Recebimentos", "group"],
			["Saídas", "section"],
			["Repasses a parceiros", "group"],
			["Ocupação", "group"],
			["Aluguel", "item"],
			["Total de saídas", "total"],
			["Saldo do mês", "balance"],
			["Acumulado no ano", "total"],
			["Imposto calculado nos recebimentos (referência)", "note"],
		]);
		expect(rows[5]).toMatchObject({ categoryId: "c1", nested: true });
		expect(rows[4]?.toggle).toEqual({ key: "g1", open: true });
		expect(rows[1]?.toggle).toEqual({ key: "inflows", open: false });
	});

	it("opens everything in the general view and shows what is still to pay", () => {
		const flow = { ...FLOW, unpaid: line("unpaid", "Ainda a pagar", 5) };
		const labels = displayRows(flow, "all", new Set()).map((row) => row.label);
		expect(labels).toContain("Pix");
		expect(labels).toContain("Comissões");
		expect(labels).toContain("Ainda a pagar (não entra no saldo)");
	});
});
