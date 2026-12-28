import type { z } from "zod";
import type { Procedure } from "../ports/index.ts";
import {
	createNamedItemInput,
	namedItemUseCases,
	renameNamedItemInput,
	type SetNamedItemActiveInput,
} from "./named-items.ts";
import { moneyCents } from "./shared.ts";

/** The usual price is optional; zero would say the same as none. */
const defaultAmount = moneyCents("Preço inválido.")
	.positive("O preço padrão deve ser maior que zero. Sem preço, deixe vazio.")
	.nullable();

export const createProcedureInput = createNamedItemInput.extend({
	defaultAmountCents: defaultAmount.default(null),
});
export const updateProcedureInput = renameNamedItemInput.extend({
	defaultAmountCents: defaultAmount.optional(),
});

const procedureUseCases = namedItemUseCases<Procedure>({
	repository: (repos) => repos.procedures,
	notFoundMessage: "Procedimento não encontrado.",
	createInput: createProcedureInput,
	updateInput: updateProcedureInput,
});

export type CreateProcedureInput = z.input<typeof createProcedureInput>;
export type UpdateProcedureInput = z.input<typeof updateProcedureInput>;
export type SetProcedureActiveInput = SetNamedItemActiveInput;

export const listProcedures = procedureUseCases.list;
export const createProcedure = procedureUseCases.create;
/** Changes the name and, when given, the usual price (null takes it away). */
export const updateProcedure = procedureUseCases.update;
/** Inactive items leave the pickers but stay on the records that use them. */
export const setProcedureActive = procedureUseCases.setActive;
