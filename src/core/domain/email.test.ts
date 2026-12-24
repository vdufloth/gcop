import { describe, expect, it } from "vitest";
import { isEmailAddress } from "./email.ts";

describe("isEmailAddress", () => {
	it("accepts common addresses", () => {
		for (const good of ["mae@example.com", "a.b+c@clinica.example.com.br"]) {
			expect(isEmailAddress(good), good).toBe(true);
		}
	});

	it("refuses typing mistakes", () => {
		for (const bad of [
			"",
			"mae",
			"mae@",
			"mae@example",
			"@example.com",
			"m e@a.com",
			"a@b..com",
			"a@b@c.com",
		]) {
			expect(isEmailAddress(bad), bad).toBe(false);
		}
	});
});
