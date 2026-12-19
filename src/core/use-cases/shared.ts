import { z } from "zod";
import { isIsoDate, isYearMonth, monthOf, type YearMonth } from "../domain/dates.ts";
import { searchKey } from "../domain/text.ts";
import { type ClinicContext, DomainError } from "./context.ts";

/** Zod pieces and checks shared by the registry use cases. */

export const recordId = z
	.string({ error: "Registro inválido." })
	.min(1, "Registro inválido.")
	.max(64, "Registro inválido.");

export const recordName = z
	.string({ error: "Informe o nome." })
	.trim()
	.min(1, "Informe o nome.")
	.max(120, "O nome deve ter no máximo 120 caracteres.");

export const optionalText = z
	.string({ error: "Texto inválido." })
	.trim()
	.max(2000, "O texto deve ter no máximo 2000 caracteres.")
	.nullish()
	.transform((value) => value || null);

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
		activeOnly: z.boolean().default(false),
	})
	.default({ activeOnly: false });

export type ListFilter = z.input<typeof listFilter>;

/**
 * Names are unique per clinic regardless of case and accents. Lists of
 * registry records are short, so the comparison is done here.
 */
export function assertNameAvailable(
	existing: ReadonlyArray<{ id: string; name: string }>,
	name: string,
	exceptId: string | null,
	message: string,
): void {
	const key = searchKey(name);
	const taken = existing.some(
		(item) => item.id !== exceptId && searchKey(item.name) === key,
	);
	if (taken) throw new DomainError("invalid", message);
}

export const isoDate = z
	.string({ error: "Informe a data." })
	.refine(isIsoDate, "Data inválida.");

/** A month to list; when absent, the use case takes the clinic's current month. */
export const optionalMonth = z
	.string({ error: "Mês inválido." })
	.refine(isYearMonth, "Mês inválido.")
	.optional();

/** An optional reference to another record: "" and null mean "none". */
export const optionalId = z
	.string({ error: "Registro inválido." })
	.max(64, "Registro inválido.")
	.nullish()
	.transform((value) => value || null);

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
