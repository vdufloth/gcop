/*
 * The account this page was loaded with. Signing in to another one in another
 * tab changes the browser's cookie, not what this page shows: every request
 * says whose page it is, and the server refuses it when the session is someone
 * else's (`server/clinic-middleware.ts`), before anything is read or written.
 * It travels in a header: never in an address nor in a log.
 */

/** Only ever a reason to refuse: access is always decided by the session. */
const ACCOUNT_HEADER = "x-gcop-page-account";

let account: string | null = null;

/** Called by the clinic's layout, with the account of the shell it shows. */
export function setPageAccount(userId: string): void {
	account = userId;
}

/** The header of a request made by this page; none before a clinic is shown. */
export function pageAccountHeaders(): Record<string, string> {
	return account === null ? {} : { [ACCOUNT_HEADER]: account };
}

/**
 * Whether a request came from a page of another account than the session's. A
 * request that does not say (the first load of a page) is not.
 *
 * Example: `isFromAnotherAccount(request.headers, user.id)` → sign in again.
 */
export function isFromAnotherAccount(headers: Headers, userId: string): boolean {
	const sent = headers.get(ACCOUNT_HEADER);
	return sent !== null && sent !== userId;
}
