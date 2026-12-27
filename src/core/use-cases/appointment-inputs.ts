import { z } from "zod";
import { issuedNow } from "./invoices.ts";
import {
	clientId,
	isoDate,
	moneyCents,
	notesText,
	optionalId,
	optionalMonth,
	rateBps,
	recordId,
	recordVersion,
	requiredId,
} from "./shared.ts";

/*
 * What the appointment use cases accept. Kept apart from the use cases so each file
 * has one job: this one says what is valid, those apply the rules.
 */

/** How many open appointments a search returns when the caller does not say. */
export const OPEN_APPOINTMENTS_LIMIT = 20;
/** The most open appointments one request may ask for. */
export const OPEN_APPOINTMENTS_MAX = 500;

const appointmentFields = {
	date: isoDate,
	patientId: requiredId("Escolha o paciente."),
	procedureId: optionalId,
	partnerId: optionalId,
	/** Positive: an appointment of zero would stay "em aberto" forever. */
	amountCents: moneyCents("Informe o valor.").positive(
		"O valor do atendimento deve ser maior que zero.",
	),
	hasInvoice: z.boolean({ error: "Informe se tem nota fiscal." }),
	materialCents: moneyCents("Informe o material a repassar.")
		.nonnegative("O material a repassar não pode ser negativo.")
		.default(0),
	/**
	 * Commission typed for this appointment only. Absent: the partner's current rate on
	 * a new appointment or a new partner, the frozen rate otherwise.
	 */
	commissionRateBps: rateBps.nullish(),
	notes: notesText,
	/** The invoice registered together with it. */
	invoice: issuedNow,
};

/**
 * "Recebido agora": a receipt registered together with the new appointment, dated as
 * the appointment. `id` makes a repeated request harmless, like the appointment's own.
 */
const receivedNow = z
	.object({
		id: clientId,
		amountCents: moneyCents("Informe o valor recebido.").positive(
			"O valor do recebimento deve ser maior que zero.",
		),
		paymentMethodId: optionalId,
	})
	.nullish()
	.transform((value) => value ?? null);

/** What only a create carries: the id chosen by the caller and the receipt. */
const createOnly = { id: clientId, receivedNow };
/** What only an edit carries: which appointment and the version the form loaded. */
const updateOnly = { id: recordId, version: recordVersion };

export const createAppointmentInput = z.object({ ...createOnly, ...appointmentFields });
export const updateAppointmentInput = z.object({ ...updateOnly, ...appointmentFields });
export const appointmentIdInput = z.object({ id: recordId });
export const listAppointmentsInput = z
	.object({
		month: optionalMonth,
		status: z
			.enum(["open", "partial", "paid"], { error: "Situação inválida." })
			.optional(),
		partnerId: recordId.optional(),
	})
	.default({});
export const listAppointmentsOfInput = z.object({ patientId: recordId });
export const listOpenAppointmentsInput = z
	.object({
		/** Part of the patient's name; empty lists everything. */
		query: z
			.string({ error: "Busca inválida." })
			.max(120, "Busca longa demais.")
			.default(""),
		limit: z
			.number({ error: "Limite inválido." })
			.int("Limite inválido.")
			.min(1, "Limite inválido.")
			.max(OPEN_APPOINTMENTS_MAX, "Limite inválido.")
			.default(OPEN_APPOINTMENTS_LIMIT),
	})
	.default({ query: "", limit: OPEN_APPOINTMENTS_LIMIT });

export type CreateAppointmentInput = z.input<typeof createAppointmentInput>;
export type UpdateAppointmentInput = z.input<typeof updateAppointmentInput>;
export type AppointmentIdInput = z.input<typeof appointmentIdInput>;
export type ListAppointmentsInput = z.input<typeof listAppointmentsInput>;
export type ListAppointmentsOfInput = z.input<typeof listAppointmentsOfInput>;
export type ListOpenAppointmentsInput = z.input<typeof listOpenAppointmentsInput>;

/** The fields a create and an edit share, after validation. */
export type AppointmentFields = Omit<
	z.output<typeof createAppointmentInput>,
	"id" | "receivedNow"
>;
/** The receipt of a "recebido agora", after validation. */
export type ReceivedNow = NonNullable<z.output<typeof receivedNow>>;
