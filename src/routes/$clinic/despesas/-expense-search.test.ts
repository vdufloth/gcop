import { describe, expect, it } from "vitest";
import { expensesSearch } from "./-expense-search.ts";

describe("expensesSearch", () => {
	it("keeps the filters it knows", () => {
		expect(
			expensesSearch({
				month: "2027-03",
				category: "abc-123",
				status: "paid",
				new: "true",
			}),
		).toEqual({ month: "2027-03", category: "abc-123", status: "paid", new: true });
	});

	it("drops what is malformed", () => {
		expect(
			expensesSearch({ month: "1999-01", category: "<x>", status: "late", new: "no" }),
		).toEqual({
			month: undefined,
			category: undefined,
			status: undefined,
			new: undefined,
		});
	});
});
