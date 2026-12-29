import {
	createBrowserHistory,
	createRouter as createTanStackRouter,
	type RouterHistory,
} from "@tanstack/react-router";
import { createIsomorphicFn, getGlobalStartContext } from "@tanstack/react-start";
import { AppError } from "./components/app-error.tsx";
import { watchTrail } from "./lib/app-trail.ts";
import {
	keepBackEntries,
	releaseBackEntries,
	watchBackEntries,
} from "./lib/back-entry.ts";
import { ignoreRefusedMoves, tellRefusedMoves } from "./lib/refused-moves.ts";
import { routeTree } from "./routeTree.gen";

/** The nonce the server entry made for the request being served. */
function requestNonce(): string | undefined {
	try {
		// The framework types the request context from the app's middlewares
		// (none): `nonce` is the one the entry passes (its `BaseContext`).
		return (getGlobalStartContext() as { nonce?: string } | undefined)?.nonce;
	} catch {
		// A server function that redirects builds a router outside the request
		// context; it writes no page, so it needs no nonce.
		return undefined;
	}
}

/**
 * The page's CSP nonce (`server/security-headers.ts`). On the server, the one
 * the entry made for this request (`src/server.ts`); in the browser, the one
 * the router wrote into the page (`<meta property="csp-nonce">`), so the
 * head and scripts it renders there match the server's. Undefined in
 * development, where there is no CSP.
 */
const pageNonce = createIsomorphicFn()
	.server(requestNonce)
	.client(
		(): string | undefined =>
			document.querySelector<HTMLMetaElement>('meta[property="csp-nonce"]')?.content ||
			undefined,
	);

/** The browser's history, with what the app needs to know of it. */
function browserHistory(): RouterHistory {
	const history = tellRefusedMoves(ignoreRefusedMoves(createBrowserHistory()));
	watchTrail(history);
	return keepBackEntries(history);
}

export function getRouter() {
	// Before the router: its own listener of "back" must come after this one.
	watchBackEntries();
	const router = createTanStackRouter({
		routeTree,
		...(typeof window === "undefined" ? {} : { history: browserHistory() }),
		scrollRestoration: true,
		defaultPreload: "intent",
		defaultPreloadStaleTime: 0,
		// Inside a clinic the error takes the screen's place, under the header and menu.
		defaultErrorComponent: AppError,
		ssr: { nonce: pageNonce() },
	});
	if (typeof window !== "undefined") router.subscribe("onResolved", releaseBackEntries);

	return router;
}

declare module "@tanstack/react-router" {
	interface Register {
		router: ReturnType<typeof getRouter>;
	}
	interface StaticDataRouteOption {
		/**
		 * The screen is a twelve-month grid: from `xl` the clinic's white panel
		 * grows to fit it (see `src/routes/$clinic/route.tsx`).
		 */
		widePanel?: boolean;
		/**
		 * The screen is made of white cards: it sits on the theme's muted page,
		 * without the white panel around the content nor the flowers behind it.
		 */
		cardsPage?: boolean;
	}
}
