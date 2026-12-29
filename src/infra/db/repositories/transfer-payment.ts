import { and, between, eq } from "drizzle-orm";
import type { TransferPaymentRepository } from "../../../core/ports/transfer-payment.ts";
import type { Db } from "../client.ts";
import { rejecting } from "../errors.ts";
import { transferPayments } from "../schema.ts";

const columns = {
	id: transferPayments.id,
	partnerId: transferPayments.partnerId,
	month: transferPayments.month,
	paidDate: transferPayments.paidDate,
	amountCents: transferPayments.amountCents,
	version: transferPayments.version,
};

function atVersion(clinicId: string, paymentId: string, version: number) {
	return and(
		eq(transferPayments.clinicId, clinicId),
		eq(transferPayments.id, paymentId),
		eq(transferPayments.version, version),
	);
}

export function createTransferPaymentRepository(db: Db): TransferPaymentRepository {
	const select = () => db.select(columns).from(transferPayments);
	const ofClinic = (clinicId: string) => eq(transferPayments.clinicId, clinicId);
	return {
		async listOfMonths(clinicId, { from, to }) {
			return select().where(
				and(ofClinic(clinicId), between(transferPayments.month, from, to)),
			);
		},
		async listPaidBetween(clinicId, { from, to }) {
			return select().where(
				and(ofClinic(clinicId), between(transferPayments.paidDate, from, to)),
			);
		},
		async findById(clinicId, paymentId) {
			const [row] = await select().where(
				and(ofClinic(clinicId), eq(transferPayments.id, paymentId)),
			);
			return row ?? null;
		},
		async findOf(clinicId, partnerId, month) {
			const [row] = await select().where(
				and(
					ofClinic(clinicId),
					eq(transferPayments.partnerId, partnerId),
					eq(transferPayments.month, month),
				),
			);
			return row ?? null;
		},
		async insert(clinicId, payment) {
			await rejecting(
				"unique",
				"Este repasse já tem um pagamento registrado. Recarregue a página para conferir.",
				() => db.insert(transferPayments).values({ ...payment, clinicId, version: 1 }),
			);
		},
		async update(clinicId, paymentId, changes, expectedVersion) {
			const saved = await db
				.update(transferPayments)
				.set({ ...changes, version: expectedVersion + 1 })
				.where(atVersion(clinicId, paymentId, expectedVersion))
				.returning({ id: transferPayments.id });
			return saved.length > 0;
		},
		async delete(clinicId, paymentId, expectedVersion) {
			const deleted = await db
				.delete(transferPayments)
				.where(atVersion(clinicId, paymentId, expectedVersion))
				.returning({ id: transferPayments.id });
			return deleted.length > 0;
		},
	};
}
