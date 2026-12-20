import { describe, expect, it } from "vitest";
import {
	cellLabel,
	endChoices,
	itemDetail,
	monthToShow,
	pastChangeText,
	periodReaches,
	periodText,
	standardHint,
} from "./-cost-labels.ts";

describe("periodText", () => {
	it("describes the active period", () => {
		expect(periodText({ activeFrom: "2027-03", activeUntil: "2027-06" })).toBe(
			"mar/27 a jun/27",
		);
		expect(periodText({ activeFrom: "2027-03", activeUntil: null })).toBe(
			"desde mar/27",
		);
		expect(periodText({ activeFrom: null, activeUntil: "2027-06" })).toBe("até jun/27");
		expect(periodText({ activeFrom: null, activeUntil: null })).toBe(
			"sem data de início ou fim",
		);
	});
});

describe("cellLabel", () => {
	it("reads the amount and where it comes from", () => {
		expect(cellLabel({ amountCents: 0, source: "none" })).toBe("não conta");
		expect(cellLabel({ amountCents: 250_000, source: "default" })).toMatch(
			/2\.500,00, valor padrão$/,
		);
		expect(cellLabel({ amountCents: 0, source: "override" })).toMatch(
			/0,00, valor digitado$/,
		);
	});
});

describe("standardHint", () => {
	const item = { defaultCents: 250_000, activeFrom: "2027-03", activeUntil: null };

	it("tells what the month counts without a typed amount", () => {
		expect(standardHint(item, "2027-03")).toMatch(/^Valor padrão: .*2\.500,00\./);
		expect(standardHint(item, "2027-02")).toBe(
			"Fora do período do item (desde mar/27): deixe vazio para não contar em fevereiro de 2027.",
		);
		expect(standardHint({ ...item, defaultCents: null }, "2027-03")).toMatch(
			/não tem valor padrão/,
		);
	});
});

describe("monthToShow", () => {
	const year = { months: ["2027-01", "2027-02", "2027-03"], currentMonth: "2027-03" };

	it("prefers the picked month, then the asked one, then the current one", () => {
		expect(monthToShow(year, "2027-01", "2027-02")).toBe("2027-01");
		expect(monthToShow(year, null, "2027-02")).toBe("2027-02");
		expect(monthToShow(year, null, undefined)).toBe("2027-03");
	});

	it("falls back to January when none of them is in the year", () => {
		const other = { months: ["2028-01", "2028-02"], currentMonth: "2027-03" };
		expect(monthToShow(other, "2027-01", "2027-02")).toBe("2028-01");
	});
});

/** Amounts use a non-breaking space after "R$" (`formatBRL`). */
const plain = (text: string) => text.replaceAll("\u00a0", " ");

describe("itemDetail", () => {
	it("joins category, period and standard amount", () => {
		expect(
			plain(
				itemDetail({
					category: "Imóvel",
					defaultCents: 250_000,
					activeFrom: "2026-01",
					activeUntil: "2027-03",
				}),
			),
		).toBe("Imóvel · jan/26 a mar/27 · padrão R$ 2.500,00");
	});

	it("leaves out a missing category and names a missing standard amount", () => {
		expect(
			itemDetail({
				category: null,
				defaultCents: null,
				activeFrom: "2027-04",
				activeUntil: null,
			}),
		).toBe("desde abr/27 · sem valor padrão");
	});
});

describe("periodReaches", () => {
	const months2027 = ["2027-01", "2027-06", "2027-12"];

	it("tells whether the period touches any of the months", () => {
		expect(
			periodReaches({ activeFrom: "2027-11", activeUntil: null }, months2027),
		).toBe(true);
		expect(
			periodReaches({ activeFrom: "2026-01", activeUntil: "2026-12" }, months2027),
		).toBe(false);
		expect(
			periodReaches({ activeFrom: "2028-01", activeUntil: null }, months2027),
		).toBe(false);
	});
});

describe("endChoices", () => {
	const range = { first: "2000-01", last: "2100-12" };

	it("offers from the month after the first, opening on the current month", () => {
		expect(
			endChoices({ activeFrom: "2027-01", activeUntil: null }, "2027-03", range),
		).toEqual({
			min: "2027-02",
			max: "2100-12",
			start: "2027-03",
		});
	});

	it("never offers a month after the item's own last one", () => {
		expect(
			endChoices({ activeFrom: "2026-01", activeUntil: "2026-12" }, "2027-03", range),
		).toEqual({ min: "2026-02", max: "2026-12", start: "2026-12" });
	});

	it("opens on the first month allowed for an item that has not started", () => {
		expect(
			endChoices({ activeFrom: "2027-06", activeUntil: null }, "2027-03", range),
		).toEqual({
			min: "2027-07",
			max: "2100-12",
			start: "2027-07",
		});
	});

	it("has nothing to offer for an item that counts in a single month", () => {
		expect(
			endChoices({ activeFrom: "2027-01", activeUntil: "2027-01" }, "2027-03", range),
		).toBeNull();
	});
});

describe("pastChangeText", () => {
	it("says how many past months change, in the right number", () => {
		expect(pastChangeText({ pastMonths: 1, pastTypedAmounts: 0 })).toBe(
			"Isto muda 1 mês já passado: o Resumo desse mês muda junto.",
		);
		expect(pastChangeText({ pastMonths: 3, pastTypedAmounts: 0 })).toBe(
			"Isto muda 3 meses já passados: o Resumo desses meses muda junto.",
		);
	});

	it("says how many typed amounts are erased", () => {
		expect(pastChangeText({ pastMonths: 3, pastTypedAmounts: 1 })).toBe(
			"Isto muda 3 meses já passados: o Resumo desses meses muda junto. 1 valor digitado em mês já passado será apagado.",
		);
		expect(pastChangeText({ pastMonths: 0, pastTypedAmounts: 2 })).toBe(
			"2 valores digitados em meses já passados serão apagados.",
		);
	});
});
