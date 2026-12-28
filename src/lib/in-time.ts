import { isSigningIn, signInsAnswered, subscribeToSignIn } from "./session-gate.ts";

/** How long a save may take before the screen gives up on it and says so. */
export const SAVE_TIMEOUT_MS = 20_000;

/** What a screen says when a save took too long. */
export const NO_ANSWER = "Sem resposta ao salvar. Confira a conexão e tente de novo.";

/** Settles once nobody is being asked to sign in. */
function signInOver(): Promise<void> {
	return new Promise((resolve) => {
		const stop = subscribeToSignIn(() => {
			if (isSigningIn()) return;
			stop();
			resolve();
		});
	});
}

/**
 * The result of `work`, or "timeout" when it takes too long: a request that
 * never answers (network gone) must not hold a screen forever. The time a
 * person takes to sign in again does not count: the request is sent anew
 * after it, and gets the whole time.
 *
 * Example: `if ((await inTime(save())) === "timeout") showFailure()`.
 */
export function inTime<T>(work: Promise<T>): Promise<T | "timeout"> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	let over = false;
	const limit = new Promise<"timeout">((resolve) => {
		function wait(): void {
			const before = signInsAnswered();
			timer = setTimeout(async () => {
				if (isSigningIn()) await signInOver();
				if (over) return;
				if (signInsAnswered() === before) resolve("timeout");
				else wait();
			}, SAVE_TIMEOUT_MS);
		}
		wait();
	});
	return Promise.race([work, limit]).finally(() => {
		over = true;
		clearTimeout(timer);
	});
}
