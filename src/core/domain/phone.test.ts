import { describe, expect, it } from "vitest";
import { formatPhone, normalizePhone } from "./phone.ts";

describe("normalizePhone", () => {
	it("keeps only the digits", () => {
		expect(normalizePhone("(11) 98765-4321")).toBe("11987654321");
		expect(normalizePhone("+55 11 3456-7890")).toBe("551134567890");
	});

	it("rejects numbers that are too short or too long", () => {
		expect(normalizePhone("98765-4321")).toBeNull();
		expect(normalizePhone("12345678901234")).toBeNull();
		expect(normalizePhone("")).toBeNull();
	});
});

describe("formatPhone", () => {
	it("formats mobile and landline numbers, with or without country code", () => {
		expect(formatPhone("11987654321")).toBe("(11) 98765-4321");
		expect(formatPhone("1134567890")).toBe("(11) 3456-7890");
		expect(formatPhone("5511987654321")).toBe("(11) 98765-4321");
	});

	it("returns unknown shapes unchanged", () => {
		expect(formatPhone("123")).toBe("123");
	});
});
