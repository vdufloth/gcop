import {
	type CreateNamedItemInput,
	namedItemUseCases,
	type RenameNamedItemInput,
	type SetNamedItemActiveInput,
} from "./named-items.ts";

const paymentMethodUseCases = namedItemUseCases({
	repository: (repos) => repos.paymentMethods,
	notFoundMessage: "Forma de pagamento não encontrada.",
});

export type CreatePaymentMethodInput = CreateNamedItemInput;
export type RenamePaymentMethodInput = RenameNamedItemInput;
export type SetPaymentMethodActiveInput = SetNamedItemActiveInput;

export const listPaymentMethods = paymentMethodUseCases.list;
/** New items go to the end of the list. */
export const createPaymentMethod = paymentMethodUseCases.create;
export const renamePaymentMethod = paymentMethodUseCases.rename;
/** Inactive items leave the pickers but stay on the records that use them. */
export const setPaymentMethodActive = paymentMethodUseCases.setActive;
