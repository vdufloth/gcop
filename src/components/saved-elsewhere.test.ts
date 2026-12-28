import { describe, expect, it, vi } from "vitest";
import { elsewhere, messageElsewhere } from "./saved-elsewhere.ts";

describe("elsewhere", () => {
	it("is only for a month other than the one on the screen", () => {
		const open = vi.fn();
		const listed = { month: "2027-03", open };
		expect(elsewhere("2027-03-31", listed)).toBeUndefined();
		expect(elsewhere("2027-02-10", undefined)).toBeUndefined();
		const other = elsewhere("2027-02-10", listed);
		expect(other?.month).toBe("2027-02");
		other?.open();
		expect(open).toHaveBeenCalledWith("2027-02");
	});
});

describe("messageElsewhere", () => {
	it("says the month", () => {
		expect(messageElsewhere("Recebimento registrado.", { month: "2027-02" })).toBe(
			"Recebimento registrado em fevereiro de 2027.",
		);
		expect(
			messageElsewhere("Despesa salva.", {
				month: "2027-04",
				joint: ", com vencimento em",
			}),
		).toBe("Despesa salva, com vencimento em abril de 2027.");
	});
});
