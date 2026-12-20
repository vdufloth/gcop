import {
	createRootRoute,
	type ErrorComponentProps,
	HeadContent,
	Scripts,
} from "@tanstack/react-router";
import { type ReactNode, useEffect } from "react";
import { AppError } from "../components/app-error.tsx";
import { HOLD_INPUT_SCRIPT, useAppStarted } from "../lib/app-ready.ts";
import { NOT_FOUND_TITLE, rootTitle, type TitleMatch } from "../lib/page-title.ts";
import { reloadOnStaleBuild } from "../lib/stale-build.ts";
import { EARLY_INSTALL_PROMPT_SCRIPT, startWebApp } from "../lib/web-app.ts";
import appCss from "../styles.css?url";

/** A page without the clinic layout; left and right clear the notch in landscape. */
const PAGE_MAIN =
	"mx-auto max-w-md py-6 pr-[calc(1.5rem+env(safe-area-inset-right))] pl-[calc(1.5rem+env(safe-area-inset-left))]";

export const Route = createRootRoute({
	head: ({ matches }) => ({
		meta: [
			{ charSet: "utf-8" },
			// cover: the app draws under the notch; the clinic layout pads the safe areas.
			{
				name: "viewport",
				content: "width=device-width, initial-scale=1, viewport-fit=cover",
			},
			{ name: "robots", content: "noindex, nofollow" },
			// Installed app (PWA): colour of the browser bar and the iOS home-screen app.
			{ name: "theme-color", content: "#ffffff" },
			{ name: "mobile-web-app-capable", content: "yes" },
			{ name: "apple-mobile-web-app-capable", content: "yes" },
			{ name: "apple-mobile-web-app-title", content: "GCOP" },
			{ name: "apple-mobile-web-app-status-bar-style", content: "default" },
			// A screen below names itself; this one says when a page could not be shown.
			{ title: rootTitle(matches as TitleMatch[]) },
		],
		links: [
			{ rel: "stylesheet", href: appCss },
			{ rel: "manifest", href: "/manifest.webmanifest" },
			{ rel: "icon", href: "/icons/icon.svg", type: "image/svg+xml" },
			{ rel: "icon", href: "/icons/favicon-32.png", type: "image/png", sizes: "32x32" },
			{ rel: "apple-touch-icon", href: "/icons/apple-touch-icon.png" },
		],
		// Inline, before the app's scripts: Chromium may offer the install before
		// the app starts (lib/web-app.ts), and keys and forms are held until the
		// app takes over (lib/app-ready.ts).
		// Phase 10's CSP must allow both (hash).
		scripts: [
			{ children: EARLY_INSTALL_PROMPT_SCRIPT },
			{ children: HOLD_INPUT_SCRIPT },
		],
	}),
	shellComponent: RootDocument,
	errorComponent: RootError,
	notFoundComponent: () => (
		<main className={PAGE_MAIN}>
			<h1 className="text-xl font-semibold">{NOT_FOUND_TITLE}</h1>
			<a className="mt-4 inline-block underline" href="/">
				Voltar ao início
			</a>
		</main>
	),
});

/** The root's error screen has no layout around it: it brings its own `<main>`. */
function RootError(props: ErrorComponentProps) {
	return (
		<main className={PAGE_MAIN}>
			<AppError {...props} />
		</main>
	);
}

function RootDocument({ children }: { children: ReactNode }) {
	// Service worker and install invitation (lib/web-app.ts), in the browser only.
	useEffect(startWebApp, []);
	// A page left open across a deploy reloads once into the new build.
	useEffect(reloadOnStaleBuild, []);
	// Busy until the app takes over the page: see lib/app-ready.ts.
	const started = useAppStarted();

	return (
		<html lang="pt-BR">
			<head>
				<HeadContent />
			</head>
			<body aria-busy={started ? undefined : true}>
				{children}
				<Scripts />
			</body>
		</html>
	);
}
