import type { BetterAuthPlugin } from "better-auth";

/**
 * The library routes the app serves under `/api/auth`: sign in and sign out
 * (the browser's auth client), plus the library's health and error pages.
 * Everything else the library defines is closed, `/get-session` included: it
 * answers the session's own token, address and e-mail to any script of the
 * page, and the app reads the session only on the server (`auth.api`).
 */
export const SERVED_AUTH_PATHS: readonly string[] = [
	"/sign-in/email",
	"/sign-out",
	"/ok",
	"/error",
];

/**
 * Answers 404 to every library route outside `SERVED_AUTH_PATHS`.
 *
 * The library serves many routes the app has no screen for (verify password,
 * change password or e-mail, update or delete the user, list and revoke
 * sessions, password reset, social accounts). Each is a way around the app's
 * own rules: `/verify-password`, for one, tells whether a guess is the current
 * password without the per-session limit of the password change. An allowlist
 * also closes whatever route a library upgrade adds; the library's own
 * `disabledPaths` is a list of exact paths, so it can express neither that nor
 * routes with a parameter (`/reset-password/:token`, `/callback/:id`).
 *
 * The comparison is exact (no trailing slash, no other case): a path the
 * router might still accept in another spelling is simply closed. Calls made
 * on the server (`auth.api.*`) do not pass through here.
 *
 * Example: `betterAuth({ plugins: [onlyServedRoutes()] })`.
 */
export function onlyServedRoutes(): BetterAuthPlugin {
	return {
		id: "only-served-routes",
		async onRequest(request, context) {
			const basePath = new URL(context.baseURL).pathname.replace(/\/$/, "");
			const { pathname } = new URL(request.url);
			const served = SERVED_AUTH_PATHS.some((path) => pathname === basePath + path);
			return served ? undefined : { response: new Response(null, { status: 404 }) };
		},
	};
}
