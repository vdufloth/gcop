import { describe, expect, it } from "vitest";
import { RELOAD_GUARD_MS, shouldReloadForNewBuild } from "./stale-build.ts";

describe("shouldReloadForNewBuild", () => {
	const now = 1_800_000_000_000;

	it("reloads when the page never reloaded for this", () => {
		expect(shouldReloadForNewBuild(null, now)).toBe(true);
	});

	it("does not reload again right after a reload: the file is still missing", () => {
		expect(shouldReloadForNewBuild(now - 1000, now)).toBe(false);
		expect(shouldReloadForNewBuild(now - RELOAD_GUARD_MS + 1, now)).toBe(false);
	});

	it("reloads again for a later deploy", () => {
		expect(shouldReloadForNewBuild(now - RELOAD_GUARD_MS, now)).toBe(true);
	});

	it("reloads when the kept time is unreadable or in the future", () => {
		expect(shouldReloadForNewBuild(Number.NaN, now)).toBe(true);
		expect(shouldReloadForNewBuild(now + 60_000, now)).toBe(true);
	});
});
