import type { Cents } from "./money.ts";

/**
 * Breakdowns of a month's statement (the clinic's "DRE"): where the revenue
 * came from. The callers pass only the appointments and receipts of the month.
 */

/** Where money came from: an appointment, or a payer directly (other revenue). */
export type RevenueSource = "appointment" | "other";

export interface SourceReceived {
	source: RevenueSource;
	/** Receipts of the month from this source. */
	count: number;
	receivedCents: Cents;
}

/**
 * What was received split into appointments and other revenue, always in that order
 * and always both, so the two can be compared.
 *
 * Example: `receivedBySource([{ source: "other", amountCents: 90_000 }])` →
 * `[{ source: "appointment", count: 0, receivedCents: 0 }, { source: "other", count: 1,
 * receivedCents: 90_000 }]`.
 */
export function receivedBySource(
	receipts: Iterable<{ source: RevenueSource; amountCents: Cents }>,
): SourceReceived[] {
	const rows = {
		appointment: { source: "appointment" as const, count: 0, receivedCents: 0 },
		other: { source: "other" as const, count: 0, receivedCents: 0 },
	};
	for (const receipt of receipts) {
		rows[receipt.source].count += 1;
		rows[receipt.source].receivedCents += receipt.amountCents;
	}
	return [rows.appointment, rows.other];
}

export interface ProcedureRevenue {
	/** Null gathers the appointments without a procedure. */
	procedureId: string | null;
	appointmentCount: number;
	billedCents: Cents;
}

/**
 * The value of the appointments per procedure (those without one are gathered),
 * largest first.
 *
 * Example: two appointments of procedure "p1" of 100,00 and one of 30,00 without →
 * `[{ procedureId: "p1", appointmentCount: 2, billedCents: 20_000 },
 * { procedureId: null, appointmentCount: 1, billedCents: 3000 }]`.
 */
export function billedByProcedure(
	appointments: Iterable<{ amountCents: Cents; procedureId: string | null }>,
): ProcedureRevenue[] {
	const rows = new Map<string | null, ProcedureRevenue>();
	for (const appointment of appointments) {
		const row = rows.get(appointment.procedureId) ?? {
			procedureId: appointment.procedureId,
			appointmentCount: 0,
			billedCents: 0,
		};
		row.appointmentCount += 1;
		row.billedCents += appointment.amountCents;
		rows.set(appointment.procedureId, row);
	}
	return [...rows.values()].sort((a, b) => b.billedCents - a.billedCents);
}
