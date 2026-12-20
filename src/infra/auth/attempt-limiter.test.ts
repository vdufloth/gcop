import { describe, expect, it } from "vitest";
import { createAttemptLimiter, createPasswordAttempts } from "./attempt-limiter.ts";

function limiterAt(clock: { now: number }) {
	return createAttemptLimiter({ window: 60, max: 3 }, () => clock.now);
}

describe("createAttemptLimiter", () => {
	it("allows the configured number of attempts in a window and no more", () => {
		const limiter = limiterAt({ now: 0 });
		expect([1, 2, 3, 4, 5].map(() => limiter.allow("user-a"))).toEqual([
			true,
			true,
			true,
			false,
			false,
		]);
	});

	it("counts each key on its own", () => {
		const limiter = limiterAt({ now: 0 });
		for (let attempt = 0; attempt < 4; attempt++) limiter.allow("user-a");
		expect(limiter.allow("user-a")).toBe(false);
		expect(limiter.allow("user-b")).toBe(true);
	});

	it("starts over once the window that began at the first attempt is over", () => {
		const clock = { now: 1_000 };
		const limiter = limiterAt(clock);
		for (let attempt = 0; attempt < 4; attempt++) limiter.allow("user-a");
		clock.now = 60_999;
		expect(limiter.allow("user-a")).toBe(false);
		clock.now = 61_000;
		expect(limiter.allow("user-a")).toBe(true);
	});
});

describe("createPasswordAttempts", () => {
	const rules = {
		perSession: { window: 60, max: 2 },
		perAccount: { window: 60, max: 3 },
	};
	const from = (sessionId: string, userId = "user-a") => ({ sessionId, userId });

	it("gives each session its own budget", () => {
		const attempts = createPasswordAttempts(rules, () => 0);
		expect([1, 2, 3].map(() => attempts.allow(from("s1")))).toEqual([
			true,
			true,
			false,
		]);
		expect(attempts.allow(from("s2"))).toBe(true);
	});

	it("caps an account across its sessions, and no other account", () => {
		const attempts = createPasswordAttempts(rules, () => 0);
		const answers = ["s1", "s1", "s2", "s2", "s3"].map((id) =>
			attempts.allow(from(id)),
		);
		expect(answers).toEqual([true, true, true, false, false]);
		expect(attempts.allow(from("s9", "user-b"))).toBe(true);
	});

	it("does not charge the account for attempts its session's budget refused", () => {
		const attempts = createPasswordAttempts(rules, () => 0);
		for (let attempt = 0; attempt < 6; attempt++) attempts.allow(from("s1"));
		expect(attempts.allow(from("s2"))).toBe(true);
		expect(attempts.allow(from("s3"))).toBe(false);
	});
});
