import { describe, expect, it } from "vitest";
import { isOfflineError, keptWhileOffline } from "./offline.ts";

describe("isOfflineError", () => {
	it("takes any failure as offline when the browser says it is offline", () => {
		expect(isOfflineError(new Error("anything"), false)).toBe(true);
	});

	it("recognises the network failure of fetch in each browser", () => {
		for (const message of [
			"Failed to fetch",
			"Load failed",
			"NetworkError when attempting to fetch resource.",
		]) {
			expect(isOfflineError(new TypeError(message), true), message).toBe(true);
		}
	});

	it("does not take other failures for a lost connection", () => {
		expect(isOfflineError(new TypeError("x is not a function"), true)).toBe(false);
		expect(isOfflineError(new Error("Failed to fetch"), true)).toBe(false);
		expect(isOfflineError("Failed to fetch", true)).toBe(false);
	});
});

describe("keptWhileOffline", () => {
	it("keeps nothing on the server: a failure always surfaces", async () => {
		await keptWhileOffline("shell:exemplo", async () => "casca");
		await expect(
			keptWhileOffline("shell:exemplo", async () => {
				throw new TypeError("Failed to fetch");
			}),
		).rejects.toThrow("Failed to fetch");
	});
});
