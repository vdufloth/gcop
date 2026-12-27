import { isOfflineError } from "./offline.ts";

const APP_NAME = "GCOP";

/**
 * The text of the browser tab: the screen, the clinic and the app. Never put a
 * patient's name in it — titles end up in the browser's history.
 *
 * Example: `pageTitle("Atendimentos", "Clínica Exemplo")` →
 * `"Atendimentos · Clínica Exemplo · GCOP"`.
 */
export function pageTitle(...parts: string[]): string {
	return [...parts.filter((part) => part !== ""), APP_NAME].join(" · ");
}

/** The screen that answers "not found" names itself so in the tab. */
export const NOT_FOUND_TITLE = "Página não encontrada";

/** What a route's `head` knows about its match, as far as the title goes. */
export interface TitleMatch {
	/** "notFound" or "error" when the screen could not be shown. */
	status?: string;
	error?: unknown;
	/** Set by the router on the match that answers "not found". */
	_notFound?: boolean;
	/** A clinic screen has the shell; it is missing when the clinic itself was not found. */
	context?: { shell?: { clinic: { name: string } } };
}

/**
 * What the tab says instead of the screen's name when the screen could not be
 * shown: not found, no connection or another error. Null when it was shown.
 *
 * Example: `failedScreen({ status: "notFound" })` → `"Página não encontrada"`.
 */
export function failedScreen(match: TitleMatch): string | null {
	if (match.status === "notFound" || match._notFound === true) return NOT_FOUND_TITLE;
	if (match.status !== "error") return null;
	return isOfflineError(match.error) ? "Sem conexão" : "Algo deu errado";
}

/**
 * The `head` of a clinic screen: its title, or what went wrong with it.
 *
 * Example: `head: ({ match }) => clinicHead("Atendimentos", match)`.
 */
export function clinicHead(
	screen: string,
	match: TitleMatch,
): { meta: [{ title: string }] } {
	const clinicName = match.context?.shell?.clinic.name ?? "";
	return { meta: [{ title: pageTitle(failedScreen(match) ?? screen, clinicName) }] };
}

/**
 * The title of a page outside a clinic (login, not found at the root).
 *
 * Example: `rootTitle([{ status: "notFound" }])` → `"Página não encontrada · GCOP"`.
 */
export function rootTitle(matches: TitleMatch[]): string {
	for (const match of matches) {
		const failed = failedScreen(match);
		if (failed) return pageTitle(failed);
	}
	return pageTitle();
}
