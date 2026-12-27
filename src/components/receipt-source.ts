import type { ReceiptSource } from "../core/ports/index.ts";

/** Who paid a receipt: the appointment's patient, or the payer of other revenue. */
export function receiptWho(source: ReceiptSource): string {
	return source.of === "appointment"
		? source.appointment.patientName
		: source.payerName;
}

/** What a receipt is about: the appointment's procedure, or the description given. */
export function receiptWhat(source: ReceiptSource): string | null {
	return source.of === "appointment"
		? source.appointment.procedureName
		: source.description;
}

/** Where received money comes from, as the interface names it. */
export const SOURCE_LABELS: Record<ReceiptSource["of"], string> = {
	appointment: "Atendimentos",
	other: "Outras receitas",
};
