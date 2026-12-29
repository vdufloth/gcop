import { createContext, startTransition, useEffect, useState } from "react";

/*
 * The moment the app takes over a page. The server sends each screen as HTML,
 * so buttons and fields show up before React runs in the browser; until then a
 * tap does nothing, and a key pressed in a field would change what the screen
 * shows without the app knowing (a month picked with the arrows, a filter
 * typed), so the data on screen would not match the field. On a slow phone
 * that lasts long enough to matter.
 *
 * Until the app starts, `<body>` carries `aria-busy="true"` (`useAppStarted`
 * in `routes/__root.tsx`): screen readers announce the page as still loading,
 * `styles.css` makes the controls ignore taps (and shows a "wait" cursor), and
 * `HOLD_INPUT_SCRIPT` refuses keys and typing in form controls (Tab still
 * moves between them) and stops a form from going out the browser's own way.
 * Every form also says `method="post"`: if one ever went out anyway, what was
 * typed (a password, a patient's name) would not land in the address. Links
 * keep working: they load a page the ordinary way.
 *
 * If the app never starts (its code did not arrive), the page would stay
 * dead; after `STALLED_AFTER_MS` the script shows a bar with a link that
 * reloads the page. The app removes the bar when it starts.
 */

/** How long the page may stay busy before the "reload" bar shows up. */
export const STALLED_AFTER_MS = 12_000;

/** The id of the "reload" bar, removed when the app starts. */
export const STALLED_BAR_ID = "app-stalled";

/**
 * Inline in the page head, before the app's scripts; the router gives it the
 * page's CSP nonce (`server/security-headers.ts`). `change` cannot
 * be cancelled, so keys and typing are stopped before they change a value.
 */
export const HOLD_INPUT_SCRIPT = `(function(){var d=document;function busy(){var b=d.body;return!!b&&b.getAttribute("aria-busy")==="true"}function field(t){return!!t&&typeof t.closest==="function"&&!!t.closest("input,select,textarea,button,[role=combobox],[role=switch],[role=tab],[contenteditable]")}d.addEventListener("submit",function(e){if(busy())e.preventDefault()},true);d.addEventListener("keydown",function(e){if(busy()&&e.key!=="Tab"&&field(e.target))e.preventDefault()},true);d.addEventListener("beforeinput",function(e){if(busy())e.preventDefault()},true);setTimeout(function(){if(!busy()||d.getElementById("${STALLED_BAR_ID}"))return;var bar=d.createElement("div");bar.id="${STALLED_BAR_ID}";bar.setAttribute("role","alert");bar.style.cssText="position:fixed;left:1rem;right:1rem;bottom:calc(1rem + env(safe-area-inset-bottom));z-index:100;display:flex;gap:.75rem;align-items:center;justify-content:space-between;padding:.75rem 1rem;border:1px solid currentColor;border-radius:.5rem;background:Canvas;color:CanvasText;font:inherit;cursor:auto";var text=d.createElement("span");text.textContent="O app n\\u00e3o terminou de carregar.";var link=d.createElement("a");link.href=location.href;link.textContent="Recarregar";link.style.cssText="font-weight:600;text-decoration:underline;padding:.5rem";bar.appendChild(text);bar.appendChild(link);d.body.appendChild(bar)},${STALLED_AFTER_MS})})()`;

/**
 * Goes around everything on the page, with the answer of `useAppStarted`.
 *
 * React takes over a page in parts: the frame first, and what is inside a
 * `<Suspense>` (the router puts every screen in one) later, when idle. What is
 * typed in between is lost: the field goes back to what the server sent. A
 * context that changes makes React take over the parts under it before showing
 * the change, so the page stops being busy only when all of it works. Nobody
 * reads this context.
 */
export const AppStartedContext = createContext(false);

/**
 * False in the server's HTML and in the browser's first render (they must
 * match), true when the app took over the page, screen included. Only true to
 * its word with `AppStartedContext` around the page.
 *
 * Example: `<body aria-busy={useAppStarted() ? undefined : true}>`.
 */
export function useAppStarted(): boolean {
	const [started, setStarted] = useState(false);
	// A transition waits for a part whose code is still arriving.
	useEffect(() => startTransition(() => setStarted(true)), []);
	useEffect(() => {
		if (started) document.getElementById(STALLED_BAR_ID)?.remove();
	}, [started]);
	return started;
}
