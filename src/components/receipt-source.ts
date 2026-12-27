import type { ReceiptSource } from "../core/ports/index.ts";

/** Who paid a receipt: the entry's patient, or the payer of other revenue. */
export function receiptWho(source: ReceiptSource): string {
	return source.of === "entry" ? source.entry.patientName : source.payerName;
}

/** What a receipt is about: the entry's procedure, or the description given. */
export function receiptWhat(source: ReceiptSource): string | null {
	return source.of === "entry" ? source.entry.procedureName : source.description;
}

/** Where received money comes from, as the interface names it. */
export const SOURCE_LABELS: Record<ReceiptSource["of"], string> = {
	entry: "Atendimentos",
	other: "Outras receitas",
};
