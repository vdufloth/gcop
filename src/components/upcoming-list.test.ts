import { describe, expect, it } from "vitest";
import { homeHintLooks } from "./upcoming-list.tsx";

/** Rows of different patients. */
const rowsOf = (...names: string[]) =>
	names.map((name, index) => ({ id: `p${index}`, name }));

describe("homeHintLooks", () => {
	it("leaves the hint out while every name is different", () => {
		expect(homeHintLooks(rowsOf("Ana", "Bia"))).toEqual([undefined, undefined]);
	});

	it("shows it on every screen for two of the first three rows", () => {
		expect(homeHintLooks(rowsOf("Ana", "Bia", "ANA"))).toEqual(["", undefined, ""]);
	});

	it("keeps it off a phone when the other row is not there", () => {
		expect(homeHintLooks(rowsOf("Ana", "Bia", "Caio", "Aná"))).toEqual([
			"not-print:max-md:hidden",
			undefined,
			undefined,
			"not-print:max-md:hidden",
		]);
	});

	it("leaves it out for one patient in two rows", () => {
		const ana = { id: "p1", name: "Ana" };
		expect(homeHintLooks([ana, ana])).toEqual([undefined, undefined]);
	});
});
