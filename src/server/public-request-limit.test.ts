import { describe, expect, it } from "vitest";
import {
	createRequestLimiter,
	PUBLIC_REQUEST_LIMIT,
	tooManyRequests,
} from "./public-request-limit.ts";

const RULE = { window: 60, max: 2 };

/** A clock the test moves by hand. */
class FakeClock {
	at = 1_000_000;
	now = (): number => this.at;
}

describe("createRequestLimiter", () => {
	it("counts each address on its own", () => {
		const clock = new FakeClock();
		const limiter = createRequestLimiter(RULE, { now: clock.now });
		limiter.take("203.0.113.1");
		limiter.take("203.0.113.1");
		expect(limiter.take("203.0.113.1")).toEqual({
			allowed: false,
			retryAfterSeconds: 60,
		});
		expect(limiter.take("203.0.113.2")).toEqual({ allowed: true });
	});

	it("lets the address in again when its window is over", () => {
		const clock = new FakeClock();
		const limiter = createRequestLimiter(RULE, { now: clock.now });
		for (let i = 0; i < 5; i += 1) limiter.take("203.0.113.1");
		clock.at += 60_000;
		expect(limiter.take("203.0.113.1")).toEqual({ allowed: true });
	});

	it("never puts requests without an address in one shared count", () => {
		const clock = new FakeClock();
		let unknown = 0;
		const limiter = createRequestLimiter(RULE, {
			now: clock.now,
			onUnknownAddress: () => {
				unknown += 1;
			},
		});
		for (let i = 0; i < 10; i += 1) {
			expect(limiter.take(null)).toEqual({ allowed: true });
		}
		expect(unknown).toBe(10);
		expect(limiter.take("203.0.113.1")).toEqual({ allowed: true });
	});

	it("forgets windows that are over, so old addresses do not pile up", () => {
		const clock = new FakeClock();
		const limiter = createRequestLimiter({ window: 60, max: 1 }, { now: clock.now });
		limiter.take("203.0.113.1");
		clock.at += 120_000;
		// A swept address starts over like a new one.
		expect(limiter.take("203.0.113.2")).toEqual({ allowed: true });
		expect(limiter.take("203.0.113.1")).toEqual({ allowed: true });
	});
});

describe("PUBLIC_REQUEST_LIMIT", () => {
	it("is generous enough for a clinic behind one address", () => {
		expect(PUBLIC_REQUEST_LIMIT).toEqual({ window: 60, max: 60 });
	});
});

describe("tooManyRequests", () => {
	it("answers 429 with Retry-After and no body, never stored", async () => {
		const response = tooManyRequests(42);
		expect(response.status).toBe(429);
		expect(response.headers.get("retry-after")).toBe("42");
		expect(response.headers.get("cache-control")).toBe("no-store");
		expect(await response.text()).toBe("");
	});
});
