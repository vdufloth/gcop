import {
	CONDITIONS,
	type SurfaceState,
	type ToothCondition,
	type ToothState,
} from "../../core/domain/odontogram/marks.ts";

/** The colour token of each condition (src/styles.css). */
export const MARK_COLORS: Record<ToothCondition, string> = {
	caries: "--mark-caries",
	restoration: "--mark-restoration",
	sealant: "--mark-sealant",
	fracture: "--mark-fracture",
	root_canal: "--mark-root-canal",
	crown: "--mark-crown",
	extraction: "--mark-extraction",
	missing: "--mark-missing",
	erupted: "--tooth-line",
	unerupted: "--tooth-line",
};

/**
 * A tooth in words, as the chart's buttons are named: everything the drawing shows.
 *
 * Example: `"Dente 41, selante (planejado), extração indicada"`.
 */
export function toothLabel(tooth: number, state: ToothState): string {
	const words = [`Dente ${tooth}`];
	if (state.presence === "missing") words.push("ausente");
	if (state.presence === "unerupted") words.push("ainda não nasceu");
	for (const mark of [...Object.values(state.surfaces), state.rootCanal]) {
		if (mark) words.push(wordsOf(mark));
	}
	if (state.extraction) words.push(CONDITIONS.extraction.label.toLowerCase());
	return [...new Set(words)].join(", ");
}

function wordsOf({ condition, planned }: SurfaceState): string {
	return `${CONDITIONS[condition].label.toLowerCase()}${planned ? " (planejado)" : ""}`;
}
