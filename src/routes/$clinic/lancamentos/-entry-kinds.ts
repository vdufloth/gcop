import type { EntryKind } from "../../../core/domain/entry.ts";

/** The two kinds of entry, as the interface names them. */
export const ENTRY_KIND_LABELS: Record<EntryKind, string> = {
	appointment: "Atendimento",
	contract: "Contrato / outra receita",
};

export const ENTRY_KIND_OPTIONS: { value: EntryKind; label: string }[] = [
	{ value: "appointment", label: ENTRY_KIND_LABELS.appointment },
	{ value: "contract", label: ENTRY_KIND_LABELS.contract },
];
