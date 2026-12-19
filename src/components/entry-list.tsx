import { Link } from "@tanstack/react-router";
import { formatDate, type IsoDate } from "../core/domain/dates.ts";
import type { Settlement } from "../core/domain/entry.ts";
import { type Cents, formatBRL } from "../core/domain/money.ts";
import { SettlementBadge } from "./status-badge.tsx";

/** What the lists show of an entry (a subset of the use cases' `EntryView`). */
export interface EntryRow {
	id: string;
	date: IsoDate;
	patientName: string | null;
	payerName: string | null;
	procedureName: string | null;
	description: string | null;
	amountCents: Cents;
	settlement: Settlement;
}

/** Who an entry is billed to: the patient, or the payer of a contract. */
export function entryWho(entry: Pick<EntryRow, "patientName" | "payerName">): string {
	return entry.patientName ?? entry.payerName ?? "—";
}

/** What an entry is about: the procedure, or the description of a contract. */
export function entryWhat(
	entry: Pick<EntryRow, "procedureName" | "description">,
): string | null {
	return entry.procedureName ?? entry.description;
}

/** Received so far and, while something is missing, the balance. */
function settlementText({ receivedCents, openCents }: Settlement): string {
	if (receivedCents <= 0) return "Nada recebido";
	const received = `Recebido ${formatBRL(receivedCents)}`;
	return openCents > 0 ? `${received} · falta ${formatBRL(openCents)}` : received;
}

/**
 * Entries as a list of links to their detail: date, patient or payer,
 * procedure or description, amount, received and the status badge.
 *
 * Example: `<EntryList clinic="exemplo" entries={month.entries} />`.
 */
export function EntryList({
	clinic,
	entries,
	hideWho = false,
}: {
	clinic: string;
	entries: EntryRow[];
	/** On a patient's or payer's own page the name would only repeat. */
	hideWho?: boolean;
}) {
	return (
		<ul className="divide-y rounded-lg border">
			{entries.map((entry) => (
				<li key={entry.id}>
					<Link
						to="/$clinic/lancamentos/$entryId"
						params={{ clinic, entryId: entry.id }}
						className="flex min-h-14 items-center justify-between gap-3 px-4 py-2 hover:bg-accent"
					>
						<EntryRowText entry={entry} hideWho={hideWho} />
						<span className="flex shrink-0 flex-col items-end gap-1">
							<span className="font-medium tabular-nums">
								{formatBRL(entry.amountCents)}
							</span>
							<SettlementBadge status={entry.settlement.status} />
						</span>
					</Link>
				</li>
			))}
		</ul>
	);
}

function EntryRowText({ entry, hideWho }: { entry: EntryRow; hideWho: boolean }) {
	const what = entryWhat(entry);
	const title = hideWho ? (what ?? "Lançamento") : entryWho(entry);
	const details = [formatDate(entry.date), hideWho ? null : what].filter(Boolean);
	return (
		<span className="flex min-w-0 flex-col gap-0.5">
			<span className="truncate font-medium">{title}</span>
			<span className="text-sm break-words text-muted-foreground">
				{details.join(" · ")}
			</span>
			<span className="text-sm text-muted-foreground tabular-nums">
				{settlementText(entry.settlement)}
			</span>
		</span>
	);
}
