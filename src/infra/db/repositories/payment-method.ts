import { and, asc, eq } from "drizzle-orm";
import type { PaymentMethodRepository } from "../../../core/ports/payment-method.ts";
import type { Db } from "../client.ts";
import { paymentMethods } from "../schema.ts";

const columns = {
	id: paymentMethods.id,
	name: paymentMethods.name,
	sortOrder: paymentMethods.sortOrder,
	active: paymentMethods.active,
};

export function createPaymentMethodRepository(db: Db): PaymentMethodRepository {
	return {
		async list(clinicId) {
			return db
				.select(columns)
				.from(paymentMethods)
				.where(eq(paymentMethods.clinicId, clinicId))
				.orderBy(asc(paymentMethods.sortOrder), asc(paymentMethods.name));
		},
		async findById(clinicId, paymentMethodId) {
			const [row] = await db
				.select(columns)
				.from(paymentMethods)
				.where(
					and(
						eq(paymentMethods.clinicId, clinicId),
						eq(paymentMethods.id, paymentMethodId),
					),
				);
			return row ?? null;
		},
		async insert(clinicId, paymentMethod) {
			await db.insert(paymentMethods).values({ ...paymentMethod, clinicId });
		},
		async update(clinicId, paymentMethodId, changes) {
			await db
				.update(paymentMethods)
				.set(changes)
				.where(
					and(
						eq(paymentMethods.clinicId, clinicId),
						eq(paymentMethods.id, paymentMethodId),
					),
				);
		},
	};
}
