import { describe, expect, it, vi } from "vitest";
import { SignInDeclinedError } from "../lib/session-gate.ts";
import { signInFetch } from "./sign-in-fetch.ts";

const ended = () => Response.json({ to: "/login", isSerializedRedirect: true });
const saved = () =>
	Response.json({ result: { ok: true } }, { headers: { "x-tss-serialized": "true" } });

describe("signInFetch", () => {
	it("hands over any other answer as it came", async () => {
		const signIn = vi.fn();
		const failure = new Response("erro", { status: 500 });
		const missing = Response.json({ isNotFound: true });
		for (const answer of [saved(), failure, missing]) {
			const send = vi.fn(async () => answer);
			expect(await signInFetch({ send, signIn })("/_serverFn/x")).toBe(answer);
		}
		expect(signIn).not.toHaveBeenCalled();
	});

	it("sends the very same request again after each sign-in", async () => {
		const answers = [ended(), ended(), saved()];
		const send = vi.fn(async () => answers.shift() as Response);
		const signIn = vi.fn(async () => {});
		const init = { method: "POST", body: "{}" };
		const response = await signInFetch({ send, signIn })("/_serverFn/x", init);
		expect(await response.json()).toEqual({ result: { ok: true } });
		expect(signIn).toHaveBeenCalledTimes(2);
		expect(send.mock.calls).toEqual(Array(3).fill(["/_serverFn/x", init]));
	});

	it("sends nothing more when the person gives up", async () => {
		const send = vi.fn(async () => ended());
		const signIn = async () => {
			throw new SignInDeclinedError();
		};
		await expect(signInFetch({ send, signIn })("/_serverFn/x")).rejects.toBeInstanceOf(
			SignInDeclinedError,
		);
		expect(send).toHaveBeenCalledTimes(1);
	});
});
