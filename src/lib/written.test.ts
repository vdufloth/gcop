import { describe, expect, it } from "vitest";
import { writtenCpf, writtenEmail, writtenPhone, writtenZipCode } from "./written.ts";

describe("what a field is written as", () => {
	it("formats what is right and answers null for what is not", () => {
		expect(writtenCpf("52998224725")).toBe("529.982.247-25");
		expect(writtenCpf("52998224724")).toBeNull();
		expect(writtenPhone("11987654321")).toBe("(11) 98765-4321");
		expect(writtenPhone("987")).toBeNull();
		expect(writtenZipCode("01310100")).toBe("01310-100");
		expect(writtenZipCode("0131")).toBeNull();
		expect(writtenEmail("mae@example.com")).toBe("mae@example.com");
		expect(writtenEmail("mae@")).toBeNull();
	});
});
