import { describe, expect, it } from "vitest";
import {
	isFromAnotherAccount,
	pageAccountHeaders,
	setPageAccount,
} from "./page-account.ts";

describe("the account a page was loaded with", () => {
	it("says nothing before a clinic is shown, and is then accepted", () => {
		expect(pageAccountHeaders()).toEqual({});
		expect(isFromAnotherAccount(new Headers(), "conta-a")).toBe(false);
	});

	it("goes in the headers, and only the same account's session is accepted", () => {
		setPageAccount("conta-a");
		const headers = new Headers(pageAccountHeaders());
		expect(isFromAnotherAccount(headers, "conta-a")).toBe(false);
		expect(isFromAnotherAccount(headers, "conta-b")).toBe(true);
	});

	it("refuses a header that names nobody", () => {
		const headers = new Headers({ "x-gcop-page-account": "" });
		expect(isFromAnotherAccount(headers, "conta-a")).toBe(true);
	});
});
