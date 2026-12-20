import { describe, expect, it } from "vitest";
import { formatBRL } from "../../../core/domain/money.ts";
import { deducted } from "./-month-sections.tsx";

describe("deducted", () => {
	it("negates an amount and keeps zero plain", () => {
		expect(deducted(1200)).toBe(-1200);
		expect(Object.is(deducted(0), 0)).toBe(true);
		expect(formatBRL(deducted(0))).not.toContain("-");
	});
});
