import { z } from "zod";
import { searchKey } from "../domain/text.ts";
import { DomainError } from "./context.ts";

/** Zod pieces and checks shared by the registry use cases. */

export const recordId = z.string({ error: "Registro inválido." }).min(1).max(64);

export const recordName = z
	.string({ error: "Informe o nome." })
	.trim()
	.min(1, "Informe o nome.")
	.max(120, "O nome deve ter no máximo 120 caracteres.");

export const optionalText = z
	.string()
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
