import { describe, expect, it } from "vitest";
import { amountFontSize } from "./stat-cards.tsx";

describe("amountFontSize", () => {
	it("shrinks with the length of the amount, never above the usual size", () => {
		expect(amountFontSize("R$ 17.562,00")).toBe("min(1.25rem, 11.57cqi)");
		expect(amountFontSize("R$ 10.000.000,00")).toBe("min(1.25rem, 8.68cqi)");
	});
});
