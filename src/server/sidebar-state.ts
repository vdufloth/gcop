import { getCookie } from "@tanstack/react-start/server";

/**
 * The cookie in which the sidebar (`components/ui/sidebar.tsx`, generated)
 * remembers for a week whether this device left it open ("true") or folded
 * into icons ("false"). A choice about the screen, with nothing of a patient
 * or of the clinic; a cookie and not `localStorage` (`lib/device-choices.ts`)
 * because the server draws the first page and must already draw it right.
 */
const SIDEBAR_COOKIE = "sidebar_state";

/** Whether the request's device left the sidebar open: yes, unless it folded it. */
export function readSidebarOpen(): boolean {
	return getCookie(SIDEBAR_COOKIE) !== "false";
}
