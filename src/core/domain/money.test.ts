import { describe, expect, it } from "vitest";
import {
	applyRate,
	assertCents,
	formatAmount,
	formatBRL,
	moneyInputValue,
	parseBRL,
	parsePercent,
	percentInputValue,
	readMoney,
} from "./money.ts";

describe("applyRate", () => {
	it("applies basis points to cents", () => {
		expect(applyRate(40_000, 4000)).toBe(16_000);
		expect(applyRate(40_000, 600)).toBe(2400);
	});

	it("rounds half up to the cent", () => {
		// 250,50 × 30% = 75,15
		expect(applyRate(25_050, 3000)).toBe(7515);
		// 0,25 × 6% = 0,015 → 0,02
		expect(applyRate(25, 600)).toBe(2);
		expect(applyRate(-25, 600)).toBe(-2);
	});
});

describe("parseBRL", () => {
	it.each([
		["250", 25_000],
		["250,5", 25_050],
		["1.234,56", 123_456],
		["R$ 2.815,92", 281_592],
		["1234.56", 123_456],
		["12.5", 1250],
		// A lone dot followed by exactly three digits is a thousands separator.
		["1.234", 123_400],
		["R$ 12.345.678", 1_234_567_800],
	])("parses %s", (input, expected) => {
		expect(parseBRL(input)).toBe(expected);
	});

	it("rejects garbage", () => {
		expect(parseBRL("")).toBeNull();
		expect(parseBRL("abc")).toBeNull();
		expect(parseBRL("1,234")).toBeNull();
		expect(parseBRL("1.2345")).toBeNull();
		expect(parseBRL("0.500")).toBeNull();
		expect(parseBRL("1.234.5")).toBeNull();
	});
});

describe("assertCents", () => {
	it("returns an integer amount", () => {
		expect(assertCents(1500)).toBe(1500);
	});

	it("names the offending value", () => {
		expect(() => assertCents(10.5, "material")).toThrow(
			"material must be an integer number of cents, got 10.5",
		);
	});
});

describe("formatBRL", () => {
	it("formats cents as reais", () => {
		expect(formatBRL(281_592).replace(/\s/g, " ")).toBe("R$ 2.815,92");
	});
});

describe("parsePercent", () => {
	it.each([
		["40", 4000],
		["6,5", 650],
		["12.25%", 1225],
		["0", 0],
		[" 100 % ", 10_000],
	])("parses %s", (input, expected) => {
		expect(parsePercent(input)).toBe(expected);
	});

	it("rejects garbage", () => {
		expect(parsePercent("")).toBeNull();
		expect(parsePercent("abc")).toBeNull();
		expect(parsePercent("-5")).toBeNull();
		expect(parsePercent("6,555")).toBeNull();
	});

	it("round-trips with percentInputValue", () => {
		expect(percentInputValue(650)).toBe("6,5");
		expect(percentInputValue(4000)).toBe("40");
		expect(parsePercent(percentInputValue(1225))).toBe(1225);
	});
});

describe("moneyInputValue", () => {
	it("shows cents as pt-BR text without the currency", () => {
		expect(moneyInputValue(123_456)).toBe("1.234,56");
		expect(moneyInputValue(5000)).toBe("50,00");
		expect(moneyInputValue(0)).toBe("0,00");
	});

	it("round-trips with parseBRL", () => {
		expect(parseBRL(moneyInputValue(123_456))).toBe(123_456);
		expect(parseBRL(moneyInputValue(7))).toBe(7);
	});
});

describe("readMoney", () => {
	it("reads what a form field holds into cents", () => {
		expect(readMoney("1.234,56")).toBe(123_456);
		expect(readMoney("250")).toBe(25_000);
	});

	it("is null for an empty field, a non-amount or a missing field", () => {
		expect(readMoney("")).toBeNull();
		expect(readMoney("abc")).toBeNull();
		expect(readMoney(null)).toBeNull();
		expect(readMoney(undefined)).toBeNull();
	});
});

describe("formatAmount", () => {
	it("writes money without the currency symbol, negatives included", () => {
		expect(formatAmount(123_456)).toBe("1.234,56");
		expect(formatAmount(-500)).toBe("-5,00");
		expect(formatAmount(0)).toBe("0,00");
	});
});
