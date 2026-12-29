import { isRedirect } from "@tanstack/react-router";
import { loginPath } from "../core/domain/return-path.ts";
import { leavePage } from "./back-entry.ts";

/*
 * A session that ended while a screen was in use. The request that found out
 * (`server/clinic-middleware.ts`) waits here while the person signs in again
 * over the screen (`components/sign-in-again.tsx`), and is then repeated: the
 * form stays as it was. Everything here lives in the page's memory only.
 */

/** Said by whatever was being saved when the person did not sign in again. */
export const SESSION_ENDED = "Sua sessão terminou. Entre de novo para salvar.";

/** Said by a search that ran into the same. */
export const SESSION_ENDED_SEARCHING =
	"Sua sessão terminou. Entre de novo para buscar.";

/** The person closed the dialog without signing in: nothing was sent. */
export class SignInDeclinedError extends Error {
	constructor() {
		super(SESSION_ENDED);
		this.name = "SignInDeclinedError";
	}
}

interface Waiting {
	resolve: () => void;
	reject: (error: Error) => void;
}

let waiting: Waiting[] = [];
let answered = 0;
let isDialogReady = false;
let hasDeclined = false;
const listeners = new Set<() => void>();

function notify(): void {
	for (const listener of listeners) listener();
}

function settle(answer: (request: Waiting) => void): void {
	const requests = waiting;
	waiting = [];
	answered += 1;
	for (const request of requests) answer(request);
	notify();
}

/**
 * Waits until the same account signed in again; requests that find out
 * together share one dialog. Rejects with `SignInDeclinedError` when the
 * person gives up. With no dialog on the page, goes to the login page.
 *
 * Example: `await signInAgain(); // then send the same request again`.
 */
export function signInAgain(): Promise<void> {
	if (!isDialogReady) {
		leaveForLogin("assign");
		return new Promise(() => {});
	}
	return new Promise((resolve, reject) => {
		waiting.push({ resolve, reject });
		notify();
	});
}

/**
 * `signInAgain` for what the page sends by itself (a search as the name is
 * typed): once the person chose to go on without signing in, it fails at once
 * instead of asking again at every pause. What the person presses still asks.
 *
 * Example: `findPatientChoices({ data, fetch: signInFetch({ signIn: signInUnlessDeclined }) })`.
 */
export function signInUnlessDeclined(): Promise<void> {
	return hasDeclined ? Promise.reject(new SignInDeclinedError()) : signInAgain();
}

/** The server answered a request of this session: it is on (again). */
export function sessionAnswered(): void {
	hasDeclined = false;
}

/**
 * Runs a read that must wait for the person like a save does: a screen's read
 * (GET) that finds no session throws a redirect to the login page, for the
 * router to follow; read again from inside a form, it asks to sign in over it.
 *
 * Example: `const stored = await readSignedIn(() => getHealthFormRecord({ data }))`.
 */
export async function readSignedIn<T>(read: () => Promise<T>): Promise<T> {
	for (;;) {
		try {
			return await read();
		} catch (error) {
			if (!isRedirect(error)) throw error;
			await signInAgain();
		}
	}
}

/** The same account signed in: the waiting requests go on. */
export function resumeSession(): void {
	hasDeclined = false;
	settle((request) => request.resolve());
}

/** The person gave up signing in: the waiting requests fail. */
export function declineSignIn(): void {
	hasDeclined = true;
	settle((request) => request.reject(new SignInDeclinedError()));
}

/** Whether a request is waiting for the person to sign in. */
export function isSigningIn(): boolean {
	return waiting.length > 0;
}

/** How many times the dialog was answered, to tell that one came in between. */
export function signInsAnswered(): number {
	return answered;
}

/** Calls `listener` whenever `isSigningIn` may have changed. */
export function subscribeToSignIn(listener: () => void): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

/** The dialog says it is on the page; the returned function says it left. */
export function dialogReady(): () => void {
	isDialogReady = true;
	return () => {
		isDialogReady = false;
	};
}

/** The login page, which says that the session ended and comes back to the page shown now. */
export function currentLoginPath(): string {
	const { pathname, search } = window.location;
	return loginPath(`${pathname}${search}`, { ended: true });
}

/** Loads the login page: nothing this page held in memory survives. */
export function leaveForLogin(how: "assign" | "replace"): void {
	const login = currentLoginPath();
	leavePage(() => window.location[how](login));
}

/**
 * What to show when a save threw: that the session ended, when that is why,
 * or the screen's own sentence. `ended`: how to say it, when nothing was being
 * saved (`SESSION_ENDED_SEARCHING`).
 *
 * Example: `catch (error) { toast.error(failureText(error, "Não foi possível salvar.")) }`.
 */
export function failureText(
	error: unknown,
	fallback: string,
	ended = SESSION_ENDED,
): string {
	return error instanceof SignInDeclinedError ? ended : fallback;
}
