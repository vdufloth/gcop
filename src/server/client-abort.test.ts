import { describe, expect, it } from "vitest";
import {
	clientGoneResponse,
	clientLeft,
	isClientAbort,
	quietOnClientAbort,
	wholeRequest,
} from "./client-abort.ts";

/** What Node raises when the socket closes before the body was read. */
const aborted = () => Object.assign(new Error("aborted"), { code: "ECONNRESET" });

/** A POST whose body fails to arrive with the given error. */
function requestFailingWith(error: Error): Request {
	const body = new ReadableStream({
		pull(controller) {
			controller.error(error);
		},
	});
	const init = { method: "POST", body, duplex: "half" };
	return new Request("http://localhost/api/auth/sign-in/email", init);
}

describe("isClientAbort", () => {
	it("recognizes only the client leaving mid-request", () => {
		expect(isClientAbort(aborted())).toBe(true);
		expect(isClientAbort(new Error("aborted"))).toBe(false);
		expect(
			isClientAbort(Object.assign(new Error("read"), { code: "ECONNRESET" })),
		).toBe(false);
		expect(isClientAbort(new TypeError("x is not a function"))).toBe(false);
		expect(isClientAbort("aborted")).toBe(false);
	});
});

/** A request whose client aborted with the given reason. */
function abortedRequest(reason: unknown): Request {
	const controller = new AbortController();
	controller.abort(reason);
	return new Request("http://localhost/exemplo", { signal: controller.signal });
}

describe("clientLeft", () => {
	it("is true for the failed read of the body, whatever the signal says", () => {
		expect(clientLeft(new Request("http://localhost/exemplo"), aborted())).toBe(true);
	});

	it("is true when the failure is the reason of the request's own abort", () => {
		const reason = new DOMException("The operation was aborted.", "AbortError");
		expect(clientLeft(abortedRequest(reason), reason)).toBe(true);
	});

	it("is false for another error, even on an aborted request", () => {
		const request = abortedRequest(new DOMException("gone", "AbortError"));
		expect(clientLeft(request, new Error("database is locked"))).toBe(false);
		expect(clientLeft(new Request("http://localhost/exemplo"), new Error("x"))).toBe(
			false,
		);
	});
});

describe("quietOnClientAbort", () => {
	const request = new Request("http://localhost/exemplo");

	it("passes the answer through", async () => {
		const answer = new Response("ok");
		expect(await quietOnClientAbort(request, async () => answer)).toBe(answer);
	});

	it("answers quietly when the client left", async () => {
		const answer = await quietOnClientAbort(request, async () => {
			throw aborted();
		});
		expect(answer.status).toBe(clientGoneResponse().status);
	});

	it("answers quietly when the framework gives up with the abort reason", async () => {
		const reason = aborted();
		const answer = await quietOnClientAbort(abortedRequest(reason), async () => {
			throw reason;
		});
		expect(answer.status).toBe(clientGoneResponse().status);
	});

	it("lets every other error through", async () => {
		const failure = new Error("database is locked");
		await expect(
			quietOnClientAbort(request, async () => {
				throw failure;
			}),
		).rejects.toBe(failure);
	});
});

describe("wholeRequest", () => {
	it("hands back a request without body as it is", async () => {
		const request = new Request("http://localhost/api/auth/get-session");
		expect(await wholeRequest(request)).toBe(request);
	});

	it("reads the body and keeps method, address and headers", async () => {
		const request = new Request("http://localhost/api/auth/sign-in/email", {
			method: "POST",
			headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.7" },
			body: '{"email":"teste@example.com"}',
		});
		const whole = await wholeRequest(request);
		if (!(whole instanceof Request)) throw new Error("expected the request back");
		expect(whole.method).toBe("POST");
		expect(whole.url).toBe(request.url);
		expect(whole.headers.get("x-forwarded-for")).toBe("203.0.113.7");
		expect(await whole.json()).toEqual({ email: "teste@example.com" });
	});

	it("keeps following the client's abort signal", async () => {
		const controller = new AbortController();
		const request = new Request("http://localhost/_serverFn/x", {
			method: "POST",
			body: "{}",
			signal: controller.signal,
		});
		const whole = await wholeRequest(request);
		controller.abort();
		expect(whole instanceof Request && whole.signal.aborted).toBe(true);
	});

	it("answers null when the client left before the body arrived", async () => {
		expect(await wholeRequest(requestFailingWith(aborted()))).toBeNull();
	});

	it("refuses a streamed body past the limit without receiving the rest", async () => {
		let sent = 0;
		let cancelled = false;
		const body = new ReadableStream<Uint8Array>({
			pull(controller) {
				sent += 1;
				controller.enqueue(new Uint8Array(1024));
			},
			cancel() {
				cancelled = true;
			},
		});
		const init = { method: "POST", body, duplex: "half" };
		const endless = new Request("http://localhost/_serverFn/x", init);
		const answer = await wholeRequest(endless, 10 * 1024);
		expect(answer instanceof Response && answer.status).toBe(413);
		expect(cancelled).toBe(true);
		// A few chunks of read-ahead at most: the stream is endless.
		expect(sent).toBeLessThan(20);
	});

	it("accepts a streamed body of exactly the limit", async () => {
		const body = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(new Uint8Array(600));
				controller.enqueue(new Uint8Array(424));
				controller.close();
			},
		});
		const init = { method: "POST", body, duplex: "half" };
		const whole = await wholeRequest(new Request("http://localhost/x", init), 1024);
		if (!(whole instanceof Request)) throw new Error("expected the request back");
		expect((await whole.arrayBuffer()).byteLength).toBe(1024);
	});

	it("hands a GET back without reading whatever body came with it", async () => {
		const withBody = { method: "GET", body: "unexpected" } as unknown as Request;
		expect(await wholeRequest(withBody)).toBe(withBody);
	});

	it("lets another failure of the read through", async () => {
		const failure = new Error("stream broke");
		await expect(wholeRequest(requestFailingWith(failure))).rejects.toBe(failure);
	});
});
