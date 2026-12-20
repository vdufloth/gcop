import { describe, expect, it } from "vitest";
import {
	declaredBodyBytes,
	MAX_REQUEST_BYTES,
	refusalForBodySize,
} from "./request-limits.ts";

const request = (contentLength?: string) => ({
	headers: new Headers(
		contentLength === undefined ? {} : { "content-length": contentLength },
	),
});

describe("declaredBodyBytes", () => {
	it("reads the declared size, or null when there is none to trust", () => {
		expect(declaredBodyBytes(request("120").headers)).toBe(120);
		expect(declaredBodyBytes(request().headers)).toBeNull();
		expect(declaredBodyBytes(request("abc").headers)).toBeNull();
		expect(declaredBodyBytes(request("-5").headers)).toBeNull();
	});
});

describe("refusalForBodySize", () => {
	it("lets through what fits, the largest logo included", () => {
		expect(refusalForBodySize(request())).toBeNull();
		expect(refusalForBodySize(request("0"))).toBeNull();
		expect(refusalForBodySize(request(String(MAX_REQUEST_BYTES)))).toBeNull();
	});

	it("answers 413 to a body declared larger than the app reads", async () => {
		const refusal = refusalForBodySize(request(String(MAX_REQUEST_BYTES + 1)));
		expect(refusal?.status).toBe(413);
		expect(await refusal?.text()).toBe("Requisição grande demais.");
	});

	it("takes another limit when given one", () => {
		expect(refusalForBodySize(request("11"), 10)?.status).toBe(413);
		expect(refusalForBodySize(request("10"), 10)).toBeNull();
	});
});
