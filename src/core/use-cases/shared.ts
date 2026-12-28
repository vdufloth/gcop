import { z } from "zod";
import {
	EARLIEST_RECORD_DATE,
	formatDate,
	type IsoDate,
	isIsoDate,
	isKnownMonth,
	isRecordDate,
	latestRecordDate,
	monthOf,
	type YearMonth,
} from "../domain/dates.ts";
import { formatBRL, MAX_MONEY_CENTS } from "../domain/money.ts";
import { TEXT_LIMITS } from "../domain/text.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import "./zod-setup.ts";

/** Zod pieces and checks shared by the registry use cases. */

/**
 * The id of a record the input must point to; `message` is what the user reads
 * when it is missing ("Escolha o paciente.").
 *
 * Example: `patientId: requiredId("Escolha o paciente.")`.
 */
export function requiredId(message: string) {
	return z.string({ error: message }).min(1, message).max(64, "Registro inválido.");
}

export const recordId = requiredId("Registro inválido.");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Id chosen by the caller for a record it is creating (a UUID, `newId()`), so
 * sending the same create twice gives one record. Absent: the use case makes one.
 */
export const clientId = z
	.string({ error: "Registro inválido." })
	.regex(UUID, "Registro inválido.")
	.optional();

/** The version of the record the caller read; an edit is refused if it moved on. */
export const recordVersion = z
	.number({ error: "Recarregue a página e tente de novo." })
	.int("Recarregue a página e tente de novo.")
	.min(1, "Recarregue a página e tente de novo.");

const ABOVE_MAX_MONEY = `O valor máximo é ${formatBRL(MAX_MONEY_CENTS)}.`;

/**
 * An amount in cents, up to `MAX_MONEY_CENTS`. Callers add `.positive(...)` or
 * `.nonnegative(...)` with their own message.
 *
 * Example: `amountCents: moneyCents("Informe o valor.").positive("...")`.
 */
export function moneyCents(missing: string) {
	return z
		.number({ error: missing })
		.int("Valor inválido.")
		.max(MAX_MONEY_CENTS, ABOVE_MAX_MONEY);
}

export const recordName = z
	.string({ error: "Informe o nome." })
	.trim()
	.min(1, "Informe o nome.")
	.max(TEXT_LIMITS.name, `O nome deve ter no máximo ${TEXT_LIMITS.name} caracteres.`);

/**
 * An optional free text (notes, an appointment's description), empty becoming
 * `null`. Past the limit the message names the field, since a form may have
 * two of them: `subject` is the field with its verb.
 *
 * Example: `description: optionalText("A descrição deve")` → "A descrição deve
 * ter no máximo 2000 caracteres."
 */
export function optionalText(subject: string, limit: number = TEXT_LIMITS.text) {
	return z
		.string({ error: "Texto inválido." })
		.trim()
		.max(limit, `${subject} ter no máximo ${limit} caracteres.`)
		.nullish()
		.transform((value) => value || null);
}

/**
 * An optional number written with any punctuation and stored as digits: blank
 * becomes null, and what `normalize` does not recognize is refused.
 *
 * Example: `cpf: optionalDigits(normalizeCpf, "CPF inválido.")`.
 */
export function optionalDigits(
	normalize: (input: string) => string | null,
	message: string,
) {
	return z
		.string({ error: message })
		.trim()
		.nullish()
		.transform((value, issue) => {
			if (!value) return null;
			const digits = normalize(value);
			if (digits !== null) return digits;
			issue.addIssue({ code: "custom", message });
			return z.NEVER;
		});
}

/** The notes of a record (`optionalText`). */
export const notesText = optionalText("As observações devem");

/** A rate between 0% and 100%, in basis points. */
export const rateBps = z
	.number({ error: "Informe o percentual." })
	.int("O percentual aceita até duas casas decimais.")
	.min(0, "O percentual deve ficar entre 0% e 100%.")
	.max(10_000, "O percentual deve ficar entre 0% e 100%.");

export const activeFlag = z.boolean({ error: "Informe se está ativo." });

export const listFilter = z
	.object({
		/** Pickers pass `true`; settings screens list everything. */
		activeOnly: z.boolean({ error: "Filtro inválido." }).default(false),
	})
	.default({ activeOnly: false });

export type ListFilter = z.input<typeof listFilter>;

export const isoDate = z
	.string({ error: "Informe a data." })
	.refine(isIsoDate, "Data inválida.");

/**
 * A month the app works with (2000-01 to 2099-12, `isKnownMonth`).
 *
 * Example: `knownMonth.parse("2027-03")` → `"2027-03"`; `"0001-01"` throws.
 */
export const knownMonth = z
	.string({ error: "Mês inválido." })
	.refine(isKnownMonth, "Mês inválido.");

/** A month to list; when absent, the use case takes the clinic's current month. */
export const optionalMonth = knownMonth.optional();

/** An optional reference to another record: "" and null mean "none". */
export const optionalId = z
	.string({ error: "Registro inválido." })
	.max(64, "Registro inválido.")
	.nullish()
	.transform((value) => value || null);

/**
 * Appointments and receipts are dated between 2000 and five years after today (in
 * the clinic's time zone): anything else is a typo, and it would land in a
 * month nobody looks at.
 *
 * `field`: where the date is in the input.
 *
 * Example: `assertRecordDate("1999-12-31", context)` throws "A data deve ficar entre…".
 */
export function assertRecordDate(
	date: IsoDate,
	context: ClinicContext,
	field = "date",
): void {
	if (isRecordDate(date, context.today)) return;
	const latest = formatDate(latestRecordDate(context.today));
	throw new DomainError(
		"invalid",
		`A data deve ficar entre ${formatDate(EARLIEST_RECORD_DATE)} e ${latest}.`,
		field,
	);
}

/** What an edit answers when the record changed after the screen loaded it. */
export const CHANGED_ELSEWHERE =
	"Este registro foi alterado em outra tela. Recarregue para ver a versão atual.";

/**
 * Refuses an edit made over an old copy of the record. `saved` is what the
 * versioned update answered (false: no row had that version).
 *
 * Example: `assertSameVersion(appointment.version, input.version)` before writing and
 * `assertSaved(await tx.appointments.update(...))` after.
 */
export function assertSameVersion(current: number, sent: number): void {
	if (current !== sent) throw new DomainError("conflict", CHANGED_ELSEWHERE);
}

export function assertSaved(saved: boolean): void {
	if (!saved) throw new DomainError("conflict", CHANGED_ELSEWHERE);
}

/** The clinic's current month, in its own time zone. */
export function currentMonth(context: ClinicContext): YearMonth {
	return monthOf(context.today);
}

/**
 * A record that something is about to point to. It must exist in the clinic;
 * an inactive one is accepted only when it was already linked (`alreadyLinked`),
 * so old records can still be edited after a deactivation.
 *
 * Example: `linkable(await repos.partners.findById(clinicId, id), false,
 * { missing: "Parceiro não encontrado.", inactive: "Parceiro inativo." })`.
 */
export function linkable<T extends { active: boolean }>(
	record: T | null,
	alreadyLinked: boolean,
	messages: { missing: string; inactive: string },
): T {
	if (!record) throw new DomainError("invalid", messages.missing);
	if (!record.active && !alreadyLinked) {
		throw new DomainError("invalid", messages.inactive);
	}
	return record;
}
