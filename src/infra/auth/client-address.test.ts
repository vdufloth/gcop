import { describe, expect, it } from "vitest";
import {
	clientAddressOf,
	clientIpHeaderFromEnvironment,
	ipAddressOptions,
	parseClientIpHeader,
} from "./client-address.ts";

describe("parseClientIpHeader", () => {
	it("is null when unset or blank", () => {
		expect(parseClientIpHeader(undefined)).toBeNull();
		expect(parseClientIpHeader("")).toBeNull();
		expect(parseClientIpHeader("   ")).toBeNull();
	});

	it("lowercases a header name", () => {
		expect(parseClientIpHeader("CF-Connecting-IP")).toBe("cf-connecting-ip");
		expect(parseClientIpHeader(" x-real-ip ")).toBe("x-real-ip");
	});

	it("refuses what is not a header name, saying what it expected", () => {
		for (const value of [
			"cf connecting ip",
			"cf-connecting-ip:",
			"a,b",
			"-x",
			"x-",
			"é-ip",
		]) {
			expect(() => parseClientIpHeader(value), value).toThrow(
				/GCOP_CLIENT_IP_HEADER must be an HTTP header name/,
			);
		}
	});
});

describe("clientIpHeaderFromEnvironment", () => {
	it("reads GCOP_CLIENT_IP_HEADER", () => {
		expect(
			clientIpHeaderFromEnvironment({ GCOP_CLIENT_IP_HEADER: "CF-Connecting-IP" }),
		).toBe("cf-connecting-ip");
		expect(clientIpHeaderFromEnvironment({})).toBeNull();
	});

	it("is required in production, where X-Forwarded-For must be chosen explicitly", () => {
		for (const unset of [undefined, "", "  "]) {
			expect(() =>
				clientIpHeaderFromEnvironment({
					NODE_ENV: "production",
					GCOP_CLIENT_IP_HEADER: unset,
				}),
			).toThrow(/GCOP_CLIENT_IP_HEADER is required in production/);
		}
		expect(
			clientIpHeaderFromEnvironment({
				NODE_ENV: "production",
				GCOP_CLIENT_IP_HEADER: "x-forwarded-for",
			}),
		).toBe("x-forwarded-for");
		expect(clientIpHeaderFromEnvironment({ NODE_ENV: "development" })).toBeNull();
	});
});

describe("ipAddressOptions", () => {
	it("keeps the library's default without a header, and only the header with one", () => {
		expect(ipAddressOptions(null)).toBeUndefined();
		expect(ipAddressOptions("cf-connecting-ip")).toEqual({
			ipAddressHeaders: ["cf-connecting-ip"],
		});
	});
});

describe("clientAddressOf", () => {
	it("reads X-Forwarded-For as it arrives when no header is configured", () => {
		const headers = new Headers({ "x-forwarded-for": "203.0.113.7" });
		expect(clientAddressOf(headers, null)).toBe("203.0.113.7");
	});

	it("reads only the configured header", () => {
		const headers = new Headers({
			"x-forwarded-for": "198.51.100.1",
			"cf-connecting-ip": "203.0.113.7",
		});
		expect(clientAddressOf(headers, "cf-connecting-ip")).toBe("203.0.113.7");
	});

	it("does not trust a list of addresses or something that is not one", () => {
		const forged = new Headers({ "x-forwarded-for": "198.51.100.1, 203.0.113.7" });
		const garbage = new Headers({ "cf-connecting-ip": "not-an-address" });
		// Without a trusted value the library falls back to 127.0.0.1 outside
		// production (as in these tests); in production it answers null.
		expect(clientAddressOf(forged, null)).toBe("127.0.0.1");
		expect(clientAddressOf(garbage, "cf-connecting-ip")).toBe("127.0.0.1");
	});

	it("groups IPv6 addresses by /64, like the login limit", () => {
		const one = new Headers({ "cf-connecting-ip": "2001:db8:1:2::a" });
		const other = new Headers({ "cf-connecting-ip": "2001:db8:1:2::b" });
		expect(clientAddressOf(one, "cf-connecting-ip")).toBe(
			clientAddressOf(other, "cf-connecting-ip"),
		);
	});
});
