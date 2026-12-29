import { describe, expect, it } from "vitest";
import { createToggleGate } from "./use-toggle-active.ts";

describe("createToggleGate", () => {
	it("refuses the same change while it is being saved, and takes it again after", () => {
		const gate = createToggleGate();
		expect(gate.enter("a", false)).toBe(true);
		expect(gate.enter("a", false)).toBe(false);
		gate.leave("a", false);
		expect(gate.enter("a", false)).toBe(true);
	});

	it("takes the opposite change before the first one winds up, and keeps guarding it", () => {
		const gate = createToggleGate();
		gate.enter("a", false);
		expect(gate.enter("a", true)).toBe(true);
		gate.leave("a", false);
		expect(gate.enter("a", true)).toBe(false);
	});

	it("keeps items apart", () => {
		const gate = createToggleGate();
		gate.enter("a", false);
		expect(gate.enter("b", false)).toBe(true);
	});
});
