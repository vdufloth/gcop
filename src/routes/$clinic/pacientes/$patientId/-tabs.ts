import type { IsoDate } from "../../../../core/domain/dates.ts";

/** The areas of a patient's page, in order; the first one is the default. */
export const PATIENT_TABS = [
	{ value: "resumo", label: "Resumo" },
	{ value: "ficha", label: "Ficha de saúde" },
	{ value: "historico", label: "Histórico" },
	{ value: "financeiro", label: "Financeiro" },
] as const;

export type PatientTab = (typeof PATIENT_TABS)[number]["value"];

/** The tab in the address; undefined for the default one or for anything else. */
export function patientTabFromSearch(
	search: Record<string, unknown>,
): PatientTab | undefined {
	const [first, ...others] = PATIENT_TABS;
	if (search.tab === first.value) return undefined;
	return others.find((tab) => tab.value === search.tab)?.value;
}

/**
 * The open follow-up the patient is expected back for: the earliest date, and
 * one without a date only when there is no other. Undefined with none open.
 */
export function nextOpen<T extends { urgency: string; dueDate: IsoDate | null }>(
	followUps: readonly T[],
): T | undefined {
	const open = followUps.filter((followUp) => followUp.urgency !== "done");
	const dated = open
		.filter((followUp) => followUp.dueDate !== null)
		.sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""));
	return dated[0] ?? open[0];
}
