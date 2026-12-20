import type { EntryKind } from "./entry.ts";
import type { Cents } from "./money.ts";

/**
 * Breakdowns of a month's statement (the clinic's "DRE"): where the revenue
 * came from. The callers pass only the entries and receipts of the month.
 */

export interface KindRevenue {
	kind: EntryKind;
	/** Entries of this kind dated in the month. */
	entryCount: number;
	/** Billed, by entry date. */
	revenueCents: Cents;
	/** Received in the month for entries of this kind, of any month. */
	receivedCents: Cents;
}

/**
 * Billed and received split into appointments and contracts, always in that
 * order and always both, so the two can be compared.
 *
 * Example: `revenueByKind([{ kind: "contract", amountCents: 90_000 }], [])` →
 * `[{ kind: "appointment", entryCount: 0, ... }, { kind: "contract", entryCount: 1,
 * revenueCents: 90_000, receivedCents: 0 }]`.
 */
export function revenueByKind(
	entries: Iterable<{ kind: EntryKind; amountCents: Cents }>,
	receipts: Iterable<{ amountCents: Cents; entry: { kind: EntryKind } }>,
): KindRevenue[] {
	const empty = (kind: EntryKind): KindRevenue => ({
		kind,
		entryCount: 0,
		revenueCents: 0,
		receivedCents: 0,
	});
	const rows = { appointment: empty("appointment"), contract: empty("contract") };
	for (const entry of entries) {
		rows[entry.kind].entryCount += 1;
		rows[entry.kind].revenueCents += entry.amountCents;
	}
	for (const receipt of receipts) {
		rows[receipt.entry.kind].receivedCents += receipt.amountCents;
	}
	return [rows.appointment, rows.contract];
}

export interface ProcedureRevenue {
	kind: EntryKind;
	/** Null gathers the entries of that kind without a procedure. */
	procedureId: string | null;
	entryCount: number;
	revenueCents: Cents;
}

/**
 * Billed per kind and procedure (entries without one are gathered per kind),
 * largest first. A procedure used by both kinds gives two rows.
 *
 * Example: two entries of procedure "p1" of 100,00 and a contract of 900,00
 * without procedure → `[{ kind: "contract", procedureId: null, revenueCents: 90_000, ... },
 * { kind: "appointment", procedureId: "p1", entryCount: 2, revenueCents: 20_000 }]`.
 */
export function revenueByProcedure(
	entries: Iterable<{
		kind: EntryKind;
		amountCents: Cents;
		procedureId: string | null;
	}>,
): ProcedureRevenue[] {
	const rows = new Map<string, ProcedureRevenue>();
	for (const entry of entries) {
		// A procedure used by appointments and by contracts gives one row per kind.
		const key = `${entry.kind}:${entry.procedureId ?? ""}`;
		const row = rows.get(key) ?? {
			kind: entry.kind,
			procedureId: entry.procedureId,
			entryCount: 0,
			revenueCents: 0,
		};
		row.entryCount += 1;
		row.revenueCents += entry.amountCents;
		rows.set(key, row);
	}
	return [...rows.values()].sort((a, b) => b.revenueCents - a.revenueCents);
}
