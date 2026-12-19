import type { ProcedureRepository } from "../../../core/ports/procedure.ts";
import type { Db } from "../client.ts";
import { procedures } from "../schema.ts";
import { createNamedItemRepository } from "./named-item.ts";

export function createProcedureRepository(db: Db): ProcedureRepository {
	return createNamedItemRepository(
		db,
		procedures,
		"Já existe um procedimento com esse nome.",
	);
}
