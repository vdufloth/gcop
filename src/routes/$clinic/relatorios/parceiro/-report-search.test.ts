import { describe, expect, it } from "vitest";
import { partnerReportSearch } from "./-report-search.ts";

describe("partnerReportSearch", () => {
	it("keeps a month, a partner id and the initials option", () => {
		expect(
			partnerReportSearch({ month: "2027-03", partner: "p1", names: "initials" }),
		).toEqual({ month: "2027-03", partner: "p1", names: "initials" });
	});

	it("drops what is malformed", () => {
		expect(
			partnerReportSearch({ month: "março", partner: "x".repeat(65), names: "full" }),
		).toEqual({ month: undefined, partner: undefined, names: undefined });
		expect(partnerReportSearch({ partner: 12 })).toEqual({
			month: undefined,
			partner: undefined,
			names: undefined,
		});
	});
});
