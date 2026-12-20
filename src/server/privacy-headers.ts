/*
 * Headers that keep a clinic's data off the device (CLAUDE.md, "Privacidade";
 * arquitetura.md, "Web-app instalável"). Applied to every answer by the server
 * entry, `src/server.ts`:
 *
 * - pages (HTML), server functions and `/api/*` go with `Cache-Control:
 *   no-store`: the browser keeps no copy on disk, and Chromium keeps no such
 *   page in the back/forward cache, so "back" after "Sair" asks the server
 *   again (which answers the login);
 * - the clinic logo keeps its own private caching (it is versioned in the
 *   address), and the sign-out answer carries `Clear-Site-Data: "cache"`,
 *   which empties the browser's HTTP cache of this site, the logo included.
 *   The service worker's cache (Cache Storage) is not touched by it: it holds
 *   only the app's static files.
 */

const SIGN_OUT_PATH = "/api/auth/sign-out";
const SERVER_FUNCTION_PREFIX = "/_serverFn/";
const API_PREFIX = "/api/";
/** `/api/clinics/<slug>/logo`: answers its own `Cache-Control`. */
const LOGO_PATH = /^\/api\/clinics\/[^/]+\/logo$/;

function mustNotBeStored(path: string, response: Response): boolean {
	if (path.startsWith(SERVER_FUNCTION_PREFIX)) return true;
	if (path.startsWith(API_PREFIX)) return !LOGO_PATH.test(path);
	return (response.headers.get("content-type") ?? "").includes("text/html");
}

/**
 * The answer with the privacy headers it needs; the same object when it needs none.
 *
 * Example: `withPrivacyHeaders(request, await respond(request))`.
 */
export function withPrivacyHeaders(request: Request, response: Response): Response {
	const path = new URL(request.url).pathname;
	const noStore = mustNotBeStored(path, response);
	const signedOut = path === SIGN_OUT_PATH && response.ok;
	if (!noStore && !signedOut) return response;

	const headers = new Headers(response.headers);
	if (noStore) headers.set("Cache-Control", "no-store");
	if (signedOut) headers.set("Clear-Site-Data", '"cache"');
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers,
	});
}
