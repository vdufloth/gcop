import type { FollowUpCounts } from "../../../core/use-cases/follow-ups.ts";

/** The tabs of the follow-up screen, in order; `value` is what goes in `?tab=`. */
export const FOLLOW_UP_TABS = [
	{ value: "atrasados", label: "Atrasados", group: "overdue" },
	{ value: "proximos", label: "Próximos", group: "upcoming" },
	{ value: "sem-data", label: "Sem data", group: "undated" },
	{ value: "mais-adiante", label: "Mais adiante", group: "later" },
	{ value: "concluidos", label: "Concluídos", group: "done" },
] as const satisfies readonly {
	value: string;
	label: string;
	group: keyof FollowUpCounts;
}[];

export type FollowUpTab = (typeof FOLLOW_UP_TABS)[number]["value"];

/**
 * The tab named in the address, or undefined (the first tab) when it names
 * none. The first tab is left out of the address.
 *
 * Example: `tabFromSearch({ tab: "proximos" })` → `"proximos"`;
 * `tabFromSearch({ tab: "x" })` → `undefined`.
 */
export function tabFromSearch(
	search: Record<string, unknown>,
): FollowUpTab | undefined {
	const found = FOLLOW_UP_TABS.find((tab) => tab.value === search.tab);
	return found && found.value !== FOLLOW_UP_TABS[0].value ? found.value : undefined;
}
