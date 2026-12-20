import { isRedirect } from "@tanstack/react-router";
import { createMiddleware } from "@tanstack/react-start";
import { loginPath } from "../core/domain/return-path.ts";
import { clinicSlugIn } from "./action.ts";
import { requireClinicContext } from "./session.ts";

/**
 * Middleware of every server function that touches clinic data. It runs before
 * the handler: requires a signed-in user, checks the membership for the clinic
 * slug the client sent and hands the resulting `ClinicContext` to the handler
 * as `context.clinicContext`. On the calling side it sends the browser to the
 * login page when the session is gone. There is no other way to get a `ClinicContext`
 * in `src/server`, and use cases cannot be called without one.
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
	.client(async ({ next }) => {
		try {
			return await next();
		} catch (error) {
			if (isRedirect(error) && typeof window !== "undefined") {
				const { pathname, search } = window.location;
				return leaveTo(loginPath(`${pathname}${search}`));
			}
			throw error;
		}
	})
	.server(async ({ data, next }) => {
		// Middleware runs before the function's validator: `data` is still
		// exactly what the client sent.
		const clinicContext = await requireClinicContext(clinicSlugIn(data));
		return next({ context: { clinicContext } });
	});

/**
 * The only redirect a clinic server function answers is "sign in again" (the
 * session expired or was closed in another tab). The login page comes back to
 * the page shown (`loginPath`). The router follows it when a
 * screen is loading, but not when the call comes from a form or a button, where
 * it would surface as "could not save". So in the browser every such answer
 * loads the login page; the promise never settles because the page is going
 * away, which keeps the form in its pending state until then.
 */
function leaveTo(path: string): Promise<never> {
	window.location.assign(path);
	return new Promise<never>(() => {});
}
