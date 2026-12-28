import { sessionAnswered, signInAgain } from "../lib/session-gate.ts";

/**
 * Whether the server answered a server function with a redirect. The only one
 * a clinic's functions give is "sign in" (`session.ts`, `action.ts`).
 */
async function asksToSignIn(response: Response): Promise<boolean> {
	// A function's own result carries this header; a redirect is plain JSON.
	if (response.headers.has("x-tss-serialized")) return false;
	if (!response.headers.get("content-type")?.includes("application/json")) return false;
	const answer: unknown = await response.clone().json();
	return (
		typeof answer === "object" &&
		answer !== null &&
		(answer as { isSerializedRedirect?: unknown }).isSerializedRedirect === true
	);
}

/**
 * `fetch` for what a form or button sends: when the session ended, waits for
 * the person to sign in again over the screen and sends the same request once
 * more. That is safe: the server refuses for lack of a session before doing
 * anything. Rejects with `SignInDeclinedError` when they give up.
 *
 * A call may bring its own (`signInUnlessDeclined`), which takes the place of the
 * middleware's.
 *
 * Example: `next({ fetch: signInFetch() })`.
 */
export function signInFetch({
	send = (...request) => fetch(...request),
	signIn = signInAgain,
}: {
	send?: typeof fetch;
	signIn?: () => Promise<void>;
} = {}): typeof fetch {
	return async (...request) => {
		for (;;) {
			const response = await send(...request);
			if (!(await asksToSignIn(response))) {
				if (response.ok) sessionAnswered();
				return response;
			}
			await signIn();
		}
	};
}
