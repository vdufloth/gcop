import { and, asc, eq, isNotNull, isNull } from "drizzle-orm";
import type {
	ExpectedRevenueItem,
	NewOtherRevenue,
	OtherRevenueItem,
	OtherRevenueRepository,
} from "../../../core/ports/other-revenue.ts";
import type { Db } from "../client.ts";
import { rejecting } from "../errors.ts";
import { partners, payers, receipts } from "../schema.ts";

/* Other revenue lives in `receipts`: the rows with a payer instead of an entry. */

function selectItems(db: Db) {
	return db
		.select({
			id: receipts.id,
			payerId: payers.id,
			payerName: payers.name,
			partnerName: partners.name,
			description: receipts.description,
			date: receipts.date,
			expectedDate: receipts.expectedDate,
			amountCents: receipts.amountCents,
			paymentMethodId: receipts.paymentMethodId,
			notes: receipts.notes,
			version: receipts.version,
			terms: {
				partnerId: receipts.partnerId,
				hasInvoice: receipts.hasInvoice,
				taxRateBps: receipts.taxRateBps,
				commissionRateBps: receipts.commissionRateBps,
			},
		})
		.from(receipts)
		.innerJoin(
			payers,
			and(eq(payers.id, receipts.payerId), eq(payers.clinicId, receipts.clinicId)),
		)
		.leftJoin(
			partners,
			and(
				eq(partners.id, receipts.partnerId),
				eq(partners.clinicId, receipts.clinicId),
			),
		);
}

function isExpected(item: OtherRevenueItem): item is ExpectedRevenueItem {
	return item.date === null && item.expectedDate !== null;
}

/** The record as the table stores it: the terms are four columns. */
function columnsOf({ terms, ...revenue }: Omit<NewOtherRevenue, "id">) {
	return { ...revenue, ...terms };
}

export function createOtherRevenueRepository(db: Db): OtherRevenueRepository {
	const byId = (clinicId: string, revenueId: string) =>
		and(
			eq(receipts.clinicId, clinicId),
			eq(receipts.id, revenueId),
			isNotNull(receipts.payerId),
		);

	return {
		async insert(clinicId, { id, ...revenue }) {
			await rejecting(
				"unique",
				"Este recebimento já foi gravado. Recarregue a página para conferir.",
				() =>
					db.insert(receipts).values({
						...columnsOf(revenue),
						id,
						clinicId,
						version: 1,
					}),
			);
		},
		async findById(clinicId, revenueId) {
			const [row] = await selectItems(db).where(byId(clinicId, revenueId));
			return row ?? null;
		},
		async listExpected(clinicId) {
			const rows: OtherRevenueItem[] = await selectItems(db)
				.where(and(eq(receipts.clinicId, clinicId), isNull(receipts.date)))
				.orderBy(asc(receipts.expectedDate), asc(receipts.id));
			return rows.filter(isExpected);
		},
		async update(clinicId, revenueId, changes, expectedVersion) {
			const saved = await db
				.update(receipts)
				.set({ ...columnsOf(changes), version: expectedVersion + 1 })
				.where(and(byId(clinicId, revenueId), eq(receipts.version, expectedVersion)))
				.returning({ id: receipts.id });
			return saved.length > 0;
		},
		async delete(clinicId, revenueId) {
			await db.delete(receipts).where(byId(clinicId, revenueId));
		},
	};
}
