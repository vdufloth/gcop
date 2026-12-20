import { useRouterState } from "@tanstack/react-router";
import { useEffect, useRef } from "react";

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
