import type { Cents } from "./money.ts";

/**
 * Breakdowns of a month's statement (the clinic's "DRE"): where the revenue
 * came from. The callers pass only the entries and receipts of the month.
 */

/** Where money came from: an entry, or a payer directly (other revenue). */
export type RevenueSource = "entry" | "other";

export interface SourceReceived {
	source: RevenueSource;
	/** Receipts of the month from this source. */
	count: number;
	receivedCents: Cents;
}

/**
 * What was received split into entries and other revenue, always in that order
 * and always both, so the two can be compared.
 *
 * Example: `receivedBySource([{ source: "other", amountCents: 90_000 }])` →
 * `[{ source: "entry", count: 0, receivedCents: 0 }, { source: "other", count: 1,
 * receivedCents: 90_000 }]`.
 */
export function receivedBySource(
	receipts: Iterable<{ source: RevenueSource; amountCents: Cents }>,
): SourceReceived[] {
	const rows = {
		entry: { source: "entry" as const, count: 0, receivedCents: 0 },
		other: { source: "other" as const, count: 0, receivedCents: 0 },
	};
	for (const receipt of receipts) {
		rows[receipt.source].count += 1;
		rows[receipt.source].receivedCents += receipt.amountCents;
	}
	return [rows.entry, rows.other];
}

export interface ProcedureRevenue {
	/** Null gathers the entries without a procedure. */
	procedureId: string | null;
	entryCount: number;
	billedCents: Cents;
}

/**
 * The value of the entries per procedure (those without one are gathered),
 * largest first.
 *
 * Example: two entries of procedure "p1" of 100,00 and one of 30,00 without →
 * `[{ procedureId: "p1", entryCount: 2, billedCents: 20_000 },
 * { procedureId: null, entryCount: 1, billedCents: 3000 }]`.
 */
export function billedByProcedure(
	entries: Iterable<{ amountCents: Cents; procedureId: string | null }>,
): ProcedureRevenue[] {
	const rows = new Map<string | null, ProcedureRevenue>();
	for (const entry of entries) {
		const row = rows.get(entry.procedureId) ?? {
			procedureId: entry.procedureId,
			entryCount: 0,
			billedCents: 0,
		};
		row.entryCount += 1;
		row.billedCents += entry.amountCents;
		rows.set(entry.procedureId, row);
	}
	return [...rows.values()].sort((a, b) => b.billedCents - a.billedCents);
}
