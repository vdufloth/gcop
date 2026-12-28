import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { inTime, SAVE_TIMEOUT_MS } from "./in-time.ts";
import { dialogReady, resumeSession, signInAgain } from "./session-gate.ts";

describe("inTime", () => {
	let leave = () => {};
	beforeEach(() => {
		vi.useFakeTimers();
		leave = dialogReady();
	});
	afterEach(() => {
		leave();
		vi.useRealTimers();
	});

	it("answers the work's result, or gives up on it", async () => {
		await expect(inTime(Promise.resolve("ok"))).resolves.toBe("ok");
		const never = inTime(new Promise(() => {}));
		await vi.advanceTimersByTimeAsync(SAVE_TIMEOUT_MS);
		await expect(never).resolves.toBe("timeout");
	});

	it("does not count the time taken to sign in again", async () => {
		const settled = vi.fn();
		inTime(signInAgain().then(() => new Promise(() => {}))).then(settled);
		await vi.advanceTimersByTimeAsync(SAVE_TIMEOUT_MS * 5);
		expect(settled).not.toHaveBeenCalled();
		resumeSession();
		await vi.advanceTimersByTimeAsync(SAVE_TIMEOUT_MS - 1);
		expect(settled).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(1);
		expect(settled).toHaveBeenCalledWith("timeout");
	});

	it("gives the whole time after a sign-in that came in the middle", async () => {
		const settled = vi.fn();
		inTime(signInAgain().then(() => new Promise(() => {}))).then(settled);
		await vi.advanceTimersByTimeAsync(SAVE_TIMEOUT_MS / 2);
		resumeSession();
		await vi.advanceTimersByTimeAsync(SAVE_TIMEOUT_MS);
		expect(settled).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(SAVE_TIMEOUT_MS);
		expect(settled).toHaveBeenCalledWith("timeout");
	});
});
