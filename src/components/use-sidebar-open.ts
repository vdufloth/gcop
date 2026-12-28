import { useState } from "react";

/** From here on there is a sidebar: Tailwind's `xl`, as in `clinic-sidebar.tsx`. */
const SIDEBAR_SHOWN = "(min-width: 80rem)";

/**
 * Undoes the cookie that `ui/sidebar.tsx` (generated) is about to write: it
 * does so right after `onOpenChange`, on every toggle. Same name and
 * attributes as there. The value comes from the cookie itself, which another
 * tab may have changed; `fallback` is for a device that has none.
 */
function keepRememberedCookie(fallback: boolean): void {
	const kept = /(?:^|; )sidebar_state=(true|false)/.exec(document.cookie)?.[1];
	queueMicrotask(() => {
		// biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is not in every browser.
		document.cookie = `sidebar_state=${kept ?? fallback}; path=/; max-age=${60 * 60 * 24 * 7}`;
	});
}

/**
 * Whether the sidebar is open, starting from what this device remembers. A
 * screen whose content needs the width (`grid`: its route's id, null for the
 * others) starts with the sidebar folded into icons, already in the server's
 * HTML; opening or folding it there lasts for that visit only. On the other
 * screens it is remembered (the cookie of `ui/sidebar.tsx`). Where no sidebar
 * shows, its shortcut (Ctrl+B) changes nothing.
 *
 * Example: `<SidebarProvider {...useSidebarOpen(shell.sidebarOpen, grid)}>`.
 */
export function useSidebarOpen(
	remembered: boolean,
	grid: string | null,
): { open: boolean; onOpenChange: (open: boolean) => void } {
	const [open, setOpen] = useState(remembered);
	const [shownGrid, setShownGrid] = useState(grid);
	const [openOverGrid, setOpenOverGrid] = useState(false);
	if (grid !== shownGrid) {
		setShownGrid(grid);
		setOpenOverGrid(false);
	}
	return {
		open: grid === null ? open : openOverGrid,
		onOpenChange: (next) => {
			const shown = window.matchMedia(SIDEBAR_SHOWN).matches;
			if (shown && grid === null) return setOpen(next);
			keepRememberedCookie(open);
			if (shown) setOpenOverGrid(next);
		},
	};
}
