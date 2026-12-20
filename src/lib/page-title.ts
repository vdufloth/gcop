const APP_NAME = "GCOP";

/**
 * The text of the browser tab: the screen, the clinic and the app. Never put a
 * patient's name in it — titles end up in the browser's history.
 *
 * Example: `pageTitle("Lançamentos", "Clínica Exemplo")` →
 * `"Lançamentos · Clínica Exemplo · GCOP"`.
 */
export function pageTitle(...parts: string[]): string {
	return [...parts.filter((part) => part !== ""), APP_NAME].join(" · ");
}

/** What a clinic screen knows about the clinic when naming its tab. */
interface TitleContext {
	shell: { clinic: { name: string } };
}

/**
 * The `head` of a clinic screen: its title.
 *
 * Example: `head: ({ match }) => clinicHead("Lançamentos", match.context)`.
 */
export function clinicHead(
	screen: string,
	context: TitleContext,
): { meta: [{ title: string }] } {
	return { meta: [{ title: pageTitle(screen, context.shell.clinic.name) }] };
}
