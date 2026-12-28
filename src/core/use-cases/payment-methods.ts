import type { PaymentMethod } from "../ports/index.ts";
import {
	type CreateNamedItemInput,
	createNamedItemInput,
	namedItemUseCases,
	type RenameNamedItemInput,
	renameNamedItemInput,
	type SetNamedItemActiveInput,
} from "./named-items.ts";

const paymentMethodUseCases = namedItemUseCases<PaymentMethod>({
	repository: (repos) => repos.paymentMethods,
	notFoundMessage: "Forma de pagamento não encontrada.",
	createInput: createNamedItemInput,
	updateInput: renameNamedItemInput,
});

export type CreatePaymentMethodInput = CreateNamedItemInput;
export type RenamePaymentMethodInput = RenameNamedItemInput;
export type SetPaymentMethodActiveInput = SetNamedItemActiveInput;

export const listPaymentMethods = paymentMethodUseCases.list;
export const createPaymentMethod = paymentMethodUseCases.create;
export const renamePaymentMethod = paymentMethodUseCases.update;
/** Inactive items leave the pickers but stay on the records that use them. */
export const setPaymentMethodActive = paymentMethodUseCases.setActive;
