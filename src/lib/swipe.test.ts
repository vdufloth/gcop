import { describe, expect, it } from "vitest";
import { followOf, isSideways, swipeStep } from "./swipe.ts";

describe("isSideways", () => {
	it("is not a tap that trembles, nor the page being scrolled", () => {
		expect(isSideways({ x: 7, y: 0 })).toBe(false);
		expect(isSideways({ x: 8, y: 0 })).toBe(true);
		expect(isSideways({ x: -30, y: 29 })).toBe(true);
		expect(isSideways({ x: 30, y: -30 })).toBe(false);
	});
});

describe("swipeStep", () => {
	it("goes back to the right and forward to the left, from 36 px on", () => {
		expect(swipeStep(36)).toBe(-1);
		expect(swipeStep(-36)).toBe(1);
		expect(swipeStep(35)).toBe(0);
		expect(swipeStep(-35)).toBe(0);
	});
});

describe("followOf", () => {
	it("follows the finger, less at the end, and never far", () => {
		expect(followOf(100, true)).toBe(45);
		expect(followOf(-100, false)).toBe(-10);
		expect(followOf(400, true)).toBe(60);
		expect(followOf(-400, true)).toBe(-60);
	});
});
