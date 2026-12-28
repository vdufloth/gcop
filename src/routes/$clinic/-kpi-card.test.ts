import { describe, expect, it } from "vitest";
import { figureFontSize } from "./-kpi-card.tsx";

describe("figureFontSize", () => {
	it("fits the longest figure of the row, never above the usual size", () => {
		expect(figureFontSize(["R$ 10,00", "3"])).toBe("min(var(--figure-size), 22.03cqi)");
		expect(figureFontSize(["3", "-R$ 1.554,23", "R$ 10,00"])).toBe(
			"min(var(--figure-size), 15.27cqi)",
		);
	});
});
