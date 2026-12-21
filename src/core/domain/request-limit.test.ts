import { describe, expect, it } from "vitest";
import {
	type CountedRequest,
	countRequest,
	isWindowOver,
	type RequestWindow,
} from "./request-limit.ts";

const RULE = { window: 60, max: 3 };
const START = 1_000_000;

/** Counts `times` (at least one) requests at `at`, starting from `window`. */
function countTimes(
	window: RequestWindow | undefined,
	at: number,
	times: number,
): CountedRequest {
	let last = countRequest(window, at, RULE);
	for (let i = 1; i < times; i += 1) last = countRequest(last.window, at, RULE);
	return last;
}

describe("countRequest", () => {
	it("allows up to the maximum in one window", () => {
		const third = countTimes(undefined, START, 3);
		expect(third.verdict).toEqual({ allowed: true });
		expect(third.window).toEqual({ startedAt: START, count: 3 });
	});

	it("refuses the next one, with the seconds left until the window ends", () => {
		const third = countTimes(undefined, START, 3);
		const fourth = countRequest(third.window, START + 15_500, RULE);
		expect(fourth.verdict).toEqual({ allowed: false, retryAfterSeconds: 45 });
	});

	it("never answers less than one second", () => {
		const third = countTimes(undefined, START, 3);
		const late = countRequest(third.window, START + 59_999, RULE);
		expect(late.verdict).toEqual({ allowed: false, retryAfterSeconds: 1 });
	});

	it("does not push the end of the wait when refusing", () => {
		const refused = countTimes(undefined, START, 10);
		expect(refused.window.startedAt).toBe(START);
		expect(countRequest(refused.window, START + 60_000, RULE).verdict).toEqual({
			allowed: true,
		});
	});

	it("opens a new window once the old one is over", () => {
		const full = countTimes(undefined, START, 3);
		const next = countRequest(full.window, START + 60_000, RULE);
		expect(next.window).toEqual({ startedAt: START + 60_000, count: 1 });
	});
});

describe("isWindowOver", () => {
	it("ends exactly `window` seconds after it started", () => {
		const window = { startedAt: START, count: 1 };
		expect(isWindowOver(window, START + 59_999, RULE)).toBe(false);
		expect(isWindowOver(window, START + 60_000, RULE)).toBe(true);
	});
});
