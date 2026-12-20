import { describe, expect, it } from "vitest";
import { whatsAppUrl } from "./whatsapp.ts";

describe("whatsAppUrl", () => {
	it("adds Brazil's code to a number stored without it", () => {
		expect(whatsAppUrl("11987654321")).toBe("https://wa.me/5511987654321");
	});

	it("offers no chat for a landline, with or without the country code", () => {
		expect(whatsAppUrl("1132654321")).toBeNull();
		expect(whatsAppUrl("551132654321")).toBeNull();
		// Eleven digits without the 9 after the DDD is not a mobile either.
		expect(whatsAppUrl("11387654321")).toBeNull();
	});

	it("keeps a foreign number as it is", () => {
		expect(whatsAppUrl("351912345678")).toBe("https://wa.me/351912345678");
	});

	it("does not mistake the area code 55 for the country code", () => {
		expect(whatsAppUrl("55987654321")).toBe("https://wa.me/5555987654321");
	});

	it("keeps a number that already has a country code", () => {
		expect(whatsAppUrl("5511987654321")).toBe("https://wa.me/5511987654321");
	});

	it("has no link without a usable number", () => {
		expect(whatsAppUrl(null)).toBeNull();
		expect(whatsAppUrl("")).toBeNull();
		expect(whatsAppUrl("12345")).toBeNull();
	});

	it("never carries a prefilled text", () => {
		expect(whatsAppUrl("11987654321")).not.toContain("?");
	});
});
