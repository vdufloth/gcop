import { useState } from "react";
import { formatDate, type IsoDate } from "../core/domain/dates.ts";
import { nettedBalanceCents } from "../core/domain/entry.ts";
import { type Cents, formatBRL } from "../core/domain/money.ts";
import { findOpenEntries } from "../server/entries.functions.ts";
import { type EntryRow, entryWhat, entryWho } from "./entry-list.tsx";
import { SearchPicker } from "./search-picker.tsx";

/** The entry a receipt goes to, as the receipt dialog needs it. */
export interface ReceiptTarget {
	id: string;
	/** Patient or payer. */
	who: string;
	date: IsoDate;
	/**
	 * Amount minus everything received, not counting the receipt being edited;
	 * negative when the entry is already overpaid.
	 */
	balanceCents: Cents;
}

/** The balance of a listed entry, as a target for a new receipt. */
export function receiptTargetOf(entry: EntryRow): ReceiptTarget {
	return {
		id: entry.id,
		who: entryWho(entry),
		date: entry.date,
		balanceCents: nettedBalanceCents(entry.settlement),
	};
}

function balanceText(balanceCents: Cents): string {
	return balanceCents < 0
		? `pago a mais ${formatBRL(-balanceCents)}`
		: `saldo ${formatBRL(balanceCents)}`;
}

/** The entry of the receipt when it is already decided (detail page, edit). */
export function TargetSummary({ target }: { target: ReceiptTarget }) {
	return (
		<p className="rounded-md border px-3 py-2 text-sm break-words">
			<span className="font-medium">{target.who}</span>
			<span className="text-muted-foreground">
				{" · "}
				{formatDate(target.date)}
				{" · "}
				{balanceText(target.balanceCents)}
			</span>
		</p>
	);
}

interface OpenEntry extends EntryRow {
	target: ReceiptTarget;
}

/**
 * Picks one of the entries that still have a balance, of any month, searching
 * by patient or payer.
 *
 * Example: `<OpenEntryPicker clinic={clinic} selected={target} onSelect={setTarget} />`.
 */
export function OpenEntryPicker({
	clinic,
	selected,
	onSelect,
}: {
	clinic: string;
	selected: ReceiptTarget | null;
	onSelect: (target: ReceiptTarget | null) => void;
}) {
	const [picked, setPicked] = useState<OpenEntry | null>(null);

	async function search(query: string): Promise<OpenEntry[]> {
		const found = await findOpenEntries({
			data: { clinicSlug: clinic, input: { query, limit: 8 } },
		});
		return found.entries.map((entry) => ({ ...entry, target: receiptTargetOf(entry) }));
	}

	return (
		<SearchPicker
			id="receipt-entry"
			placeholder="Paciente ou pagador"
			selected={selected ? picked : null}
			onSelect={(entry) => {
				setPicked(entry);
				onSelect(entry?.target ?? null);
			}}
			search={search}
			itemKey={(entry) => entry.id}
			renderItem={(entry) => <OpenEntryLine entry={entry} />}
			emptyText="Nenhum lançamento em aberto encontrado."
		/>
	);
}

function OpenEntryLine({ entry }: { entry: OpenEntry }) {
	const details = [formatDate(entry.date), entryWhat(entry)]
		.filter(Boolean)
		.join(" · ");
	return (
		<span className="flex flex-col break-words">
			<span className="font-medium">{entry.target.who}</span>
			<span className="text-muted-foreground">
				{details} · {balanceText(entry.target.balanceCents)}
			</span>
		</span>
	);
}
