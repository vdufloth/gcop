import { notFound, redirect } from "@tanstack/react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isOfflineError, isOutdated, keptWhileUnreachable } from "./offline.ts";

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

describe("keptWhileUnreachable", () => {
	const failing = (error: unknown) => async () => {
		throw error;
	};
	afterEach(() => vi.unstubAllGlobals());

	it("keeps nothing on the server: a failure always surfaces", async () => {
		await keptWhileUnreachable("shell:servidor", async () => "casca");
		await expect(
			keptWhileUnreachable("shell:servidor", failing(new TypeError("Failed to fetch"))),
		).rejects.toThrow("Failed to fetch");
	});

	it("answers the last value when there is no connection or the server fails", async () => {
		vi.stubGlobal("window", {});
		await keptWhileUnreachable("shell:exemplo", async () => "casca");
		for (const error of [new TypeError("Failed to fetch"), new Error("HTTP 500")]) {
			await expect(keptWhileUnreachable("shell:exemplo", failing(error))).resolves.toBe(
				"casca",
			);
		}
	});

	it("says an answer from memory is outdated, until the server answers", async () => {
		vi.stubGlobal("window", {});
		await keptWhileUnreachable("options:exemplo", async () => "antigas");
		expect(isOutdated("options:exemplo")).toBe(false);
		await keptWhileUnreachable("options:exemplo", failing(new Error("HTTP 500")));
		expect(isOutdated("options:exemplo")).toBe(true);
		await keptWhileUnreachable("options:exemplo", async () => "novas");
		expect(isOutdated("options:exemplo")).toBe(false);
	});

	it("has nothing to answer on the first load, nor for another clinic", async () => {
		vi.stubGlobal("window", {});
		await keptWhileUnreachable("shell:exemplo", async () => "casca");
		await expect(
			keptWhileUnreachable("shell:outra", failing(new Error("HTTP 500"))),
		).rejects.toThrow("HTTP 500");
	});

	it("never hides that the session ended or the access is gone", async () => {
		vi.stubGlobal("window", {});
		await keptWhileUnreachable("shell:exemplo", async () => "casca");
		for (const answer of [redirect({ href: "/login" }), notFound()]) {
			await expect(keptWhileUnreachable("shell:exemplo", failing(answer))).rejects.toBe(
				answer,
			);
		}
	});
});
