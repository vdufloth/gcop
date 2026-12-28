import type { Procedure, ProcedureRepository } from "../../../core/ports/procedure.ts";
import type { Db } from "../client.ts";
import { procedures } from "../schema.ts";
import { createNamedItemRepository } from "./named-item.ts";

export function createProcedureRepository(db: Db): ProcedureRepository {
	return createNamedItemRepository<Procedure>(
		db,
		procedures,
		"Já existe um procedimento com esse nome.",
		{ defaultAmountCents: procedures.defaultAmountCents },
	);
}
