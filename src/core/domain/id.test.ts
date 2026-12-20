import { describe, expect, it } from "vitest";
import { isSecretToken, newId, newSecretToken } from "./id.ts";

describe("newSecretToken", () => {
	it("is 256 bits of hex, different every time", () => {
		const tokens = new Set(Array.from({ length: 200 }, () => newSecretToken()));
		expect(tokens.size).toBe(200);
		for (const token of tokens) expect(token).toMatch(/^[0-9a-f]{64}$/);
	});

	it("carries nothing of the time, unlike an id", () => {
		const at = Date.UTC(2027, 2, 15);
		const ids = [newId(at), newId(at)];
		expect(ids[0]?.slice(0, 8)).toBe(ids[1]?.slice(0, 8));
		// Two tokens made in the same millisecond share no fixed prefix.
		const prefixes = new Set(
			Array.from({ length: 50 }, () => newSecretToken().slice(0, 4)),
		);
		expect(prefixes.size).toBeGreaterThan(40);
	});
});

describe("isSecretToken", () => {
	it("accepts only the shape newSecretToken makes", () => {
		expect(isSecretToken(newSecretToken())).toBe(true);
		for (const value of [
			"",
			"abc",
			"0193a1b2-0000-7000-8000-000000000000",
			"G".repeat(64),
			"A".repeat(64),
			`${"a".repeat(64)}/`,
			"a".repeat(65),
			null,
			42,
		]) {
			expect(isSecretToken(value)).toBe(false);
		}
	});
});
