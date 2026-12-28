import { useRouterState } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { afterRender } from "../lib/keep-place.ts";

/**
 * Moves focus to the new screen's title after moving to another screen inside
 * the app, as a page load would: a screen reader then says where it is, and
 * Tab goes on from the content instead of from the menu link. The screen is
 * told by its route (`/resumo/$month` is one screen whatever the month), so
 * the month arrows, filters and other changes of the same screen keep the
 * focus where it is. Nothing happens on the first load, nor when the new
 * screen already put the focus inside itself or a dialog holds it.
 *
 * Example: `useScreenFocus()` in the clinic layout.
 */
export function useScreenFocus(): void {
	const screen = useRouterState({ select: (state) => state.matches.at(-1)?.routeId });
	const shown = useRef(screen);

	useEffect(() => {
		if (screen === shown.current) return;
		shown.current = screen;
		focusScreenTitle();
	}, [screen]);
}

/** The title of the screen in `main` (focusable by script only), or `main` itself. */
export function focusScreenTitle(): void {
	const main = document.querySelector("main");
	if (!main) return;
	const active = document.activeElement;
	if (active && active !== document.body && main.contains(active)) return;
	if (active?.closest('[role="dialog"], [role="alertdialog"]')) return;
	const title = main.querySelector<HTMLElement>("h1") ?? main;
	if (!title.hasAttribute("tabindex")) title.setAttribute("tabindex", "-1");
	title.focus({ preventScroll: true });
}

/**
 * After "Recarregar" started a page form over: back to the top, with the focus
 * on the title, as when the page opened. The button that was pressed is gone, and
 * what was on the screen is another form.
 *
 * Example: `await router.invalidate({ sync: true }); restartScreen();`.
 */
export function restartScreen(): void {
	afterRender(() => {
		const active = document.activeElement;
		if (active instanceof HTMLElement) active.blur();
		focusScreenTitle();
		window.scrollTo({ top: 0 });
	});
}
