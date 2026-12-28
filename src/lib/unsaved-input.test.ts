import { describe, expect, it } from "vitest";
import {
	discardUnsavedInput,
	hasUnsavedInput,
	isInputDiscarded,
	registerUnsaved,
} from "./unsaved-input.ts";

describe("unsaved input", () => {
	it("is there while any form says so, and not after it is given up", () => {
		expect(hasUnsavedInput()).toBe(false);
		const stop = registerUnsaved(() => true);
		registerUnsaved(() => false);
		expect(hasUnsavedInput()).toBe(true);
		stop();
		expect(hasUnsavedInput()).toBe(false);
		registerUnsaved(() => true);
		discardUnsavedInput();
		expect(hasUnsavedInput()).toBe(false);
		expect(isInputDiscarded()).toBe(true);
	});
});
