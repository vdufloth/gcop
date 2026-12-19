import { describe, expect, it } from "vitest";
import { cellLabel, monthToShow, periodText, standardHint } from "./-cost-labels.ts";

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
