import { isRedirect, redirect } from "@tanstack/react-router";
import { createMiddleware } from "@tanstack/react-start";
import { pageAccountHeaders } from "../lib/page-account.ts";
import { currentLoginPath } from "../lib/session-gate.ts";
import { clinicSlugIn } from "./action.ts";
import { requireClinicContext } from "./session.ts";
import { signInFetch } from "./sign-in-fetch.ts";

/**
 * Middleware of every server function that touches clinic data. It runs before
 * the handler: requires a signed-in user, checks the membership for the clinic
 * slug the client sent and hands the resulting `ClinicContext` to the handler
 * as `context.clinicContext`. There is no other way to get a `ClinicContext`
 * in `src/server`, and use cases cannot be called without one.
 *
 * On the calling side it deals with a session that ended (expired, or closed
 * in another tab):
 *
 * - what a form or a button sends (POST) waits for the person to sign in again
 *   over the screen and is sent once more, so nothing typed is lost;
 * - a screen being loaded (GET) goes to the login page, which comes back to
 *   it. It is a redirect for the router to follow, not a navigation made
 *   here: a screen only preloaded (the mouse over a link) must not take the
 *   person off the page.
 *
 * Every request also says which account its page was loaded with
 * (`lib/page-account.ts`): the server answers a page of another account than
 * the session's as one whose session ended.
 *
 * It has a file of its own because the screens import it (through the server
 * functions): the build strips `.server(...)` from the browser bundle and, with
 * it, this file's only link to server-only code.
 *
 * Example: `createServerFn({ method: "GET" }).middleware([withClinic])
 * .validator(clinicOnly).handler(({ context }) => listPayers(repositories(),
 * context.clinicContext))`.
 */
export const withClinic = createMiddleware({ type: "function" })
	.client(async ({ next, method }) => {
		if (typeof window === "undefined") return next();
		const headers = pageAccountHeaders();
		if (method === "POST") return next({ headers, fetch: signInFetch() });
		try {
			return await next({ headers });
		} catch (error) {
			if (!isRedirect(error)) throw error;
			throw redirect({ href: currentLoginPath(), reloadDocument: true });
		}
	})
	.server(async ({ data, next }) => {
		// Middleware runs before the function's validator: `data` is still
		// exactly what the client sent.
		const clinicContext = await requireClinicContext(clinicSlugIn(data));
		return next({ context: { clinicContext } });
	});
