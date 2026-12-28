import type { PaymentMethodRepository } from "../../../core/ports/payment-method.ts";
import type { Db } from "../client.ts";
import { paymentMethods } from "../schema.ts";
import { createNamedItemRepository } from "./named-item.ts";

export function createPaymentMethodRepository(db: Db): PaymentMethodRepository {
	return createNamedItemRepository(
		db,
		paymentMethods,
		"Já existe uma forma de pagamento com esse nome.",
		{},
	);
}
