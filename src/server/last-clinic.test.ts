import { describe, expect, it } from "vitest";
import { secureCookies } from "./last-clinic.ts";

describe("secureCookies", () => {
	it("follows the protocol of the app's address", () => {
		expect(secureCookies("https://gcop.example", "development")).toBe(true);
		expect(secureCookies("http://127.0.0.1:3000", "production")).toBe(false);
	});

	it("falls back to production without an address", () => {
		expect(secureCookies(undefined, "production")).toBe(true);
		expect(secureCookies("", "development")).toBe(false);
	});
});
