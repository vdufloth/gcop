import {
	type CreateNamedItemInput,
	namedItemUseCases,
	type RenameNamedItemInput,
	type SetNamedItemActiveInput,
} from "./named-items.ts";

const procedureUseCases = namedItemUseCases({
	repository: (repos) => repos.procedures,
	notFoundMessage: "Procedimento não encontrado.",
});

export type CreateProcedureInput = CreateNamedItemInput;
export type RenameProcedureInput = RenameNamedItemInput;
export type SetProcedureActiveInput = SetNamedItemActiveInput;

export const listProcedures = procedureUseCases.list;
/** New items go to the end of the list. */
export const createProcedure = procedureUseCases.create;
export const renameProcedure = procedureUseCases.rename;
/** Inactive items leave the pickers but stay on the records that use them. */
export const setProcedureActive = procedureUseCases.setActive;
