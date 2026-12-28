import { redirect } from "@tanstack/react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	declineSignIn,
	dialogReady,
	failureText,
	isSigningIn,
	readSignedIn,
	resumeSession,
	SESSION_ENDED,
	SESSION_ENDED_SEARCHING,
	SignInDeclinedError,
	sessionAnswered,
	signInAgain,
	signInsAnswered,
	signInUnlessDeclined,
	subscribeToSignIn,
} from "./session-gate.ts";

describe("signInAgain", () => {
	let leave = () => {};
	afterEach(() => leave());

	it("lets every request that was waiting go on after one sign-in", async () => {
		leave = dialogReady();
		const both = Promise.all([signInAgain(), signInAgain()]);
		expect(isSigningIn()).toBe(true);
		resumeSession();
		await both;
		expect(isSigningIn()).toBe(false);
	});

	it("fails every waiting request when the person gives up", async () => {
		leave = dialogReady();
		const one = expect(signInAgain()).rejects.toBeInstanceOf(SignInDeclinedError);
		const other = expect(signInAgain()).rejects.toThrow(SESSION_ENDED);
		declineSignIn();
		await Promise.all([one, other]);
		expect(isSigningIn()).toBe(false);
	});

	it("tells the dialog when a request starts and stops waiting", async () => {
		leave = dialogReady();
		const listener = vi.fn();
		const stop = subscribeToSignIn(listener);
		const before = signInsAnswered();
		const request = signInAgain();
		expect(listener).toHaveBeenCalledTimes(1);
		resumeSession();
		await request;
		expect(listener).toHaveBeenCalledTimes(2);
		expect(signInsAnswered()).toBe(before + 1);
		stop();
	});
});

describe("signInUnlessDeclined", () => {
	let leave = () => {};
	afterEach(() => {
		sessionAnswered();
		leave();
	});

	it("asks once, and no more after the person declined", async () => {
		leave = dialogReady();
		const first = expect(signInUnlessDeclined()).rejects.toThrow(SESSION_ENDED);
		expect(isSigningIn()).toBe(true);
		declineSignIn();
		await first;
		const again = expect(signInUnlessDeclined()).rejects.toThrow(SESSION_ENDED);
		expect(isSigningIn()).toBe(false);
		await again;
	});

	it("asks again once a session was on", async () => {
		leave = dialogReady();
		for (const signedIn of [resumeSession, sessionAnswered]) {
			declineSignIn();
			signedIn();
			const asked = signInUnlessDeclined();
			expect(isSigningIn()).toBe(true);
			resumeSession();
			await asked;
		}
	});
});

describe("readSignedIn", () => {
	it("reads again once the person signed in", async () => {
		const leave = dialogReady();
		const read = vi
			.fn<() => Promise<string>>()
			.mockRejectedValueOnce(redirect({ href: "/login" }))
			.mockResolvedValue("rascunho");
		const stored = readSignedIn(read);
		await vi.waitFor(() => expect(isSigningIn()).toBe(true));
		resumeSession();
		expect(await stored).toBe("rascunho");
		leave();
	});

	it("lets any other failure through", async () => {
		const failing = readSignedIn(async () => {
			throw new Error("HTTP 500");
		});
		await expect(failing).rejects.toThrow("HTTP 500");
	});
});

describe("failureText", () => {
	it("says the session ended only when that is why", () => {
		expect(failureText(new SignInDeclinedError(), "Falhou.")).toBe(SESSION_ENDED);
		expect(failureText(new Error("rede"), "Falhou.")).toBe("Falhou.");
		const searching = [new SignInDeclinedError(), new Error("rede")].map((error) =>
			failureText(error, "Falhou.", SESSION_ENDED_SEARCHING),
		);
		expect(searching).toEqual([SESSION_ENDED_SEARCHING, "Falhou."]);
	});
});
