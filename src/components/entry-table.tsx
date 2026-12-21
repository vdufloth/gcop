import { Link } from "@tanstack/react-router";
import { formatDate } from "../core/domain/dates.ts";
import { formatBRL } from "../core/domain/money.ts";
import { EntryList, type EntryRow, entryWhat, entryWho } from "./entry-list.tsx";
import {
	LinkedRow,
	NAME_CELL,
	NUMERIC_CELL,
	RecordHead,
	RecordTable,
	rowLinkProps,
	TEXT_CELL,
} from "./record-table.tsx";
import { SettlementBadge } from "./status-badge.tsx";
import { TableCell } from "./ui/table.tsx";
import { WideOrStacked } from "./wide-table.tsx";

/**
 * Entries as a table (the wide screens of `EntryList`): date, patient or
 * payer, procedure or description, partner, amount, received, what is missing
 * (or paid beyond), invoice and status. The whole row opens the entry; its
 * link is the name (or, with `hideWho`, what it was about).
 *
 * Example: `<EntryTable clinic="exemplo" entries={rows.visible} label="Lançamentos do mês" />`.
 */
export function EntryTable({
	clinic,
	entries,
	label,
	hideWho = false,
}: {
	clinic: string;
	entries: EntryRow[];
	label: string;
	/** On a patient's or payer's own page the name would only repeat. */
	hideWho?: boolean;
}) {
	return (
		<RecordTable
			label={label}
			head={
				<>
					<RecordHead>Data</RecordHead>
					{hideWho ? null : <RecordHead>Paciente / pagador</RecordHead>}
					<RecordHead>Procedimento</RecordHead>
					<RecordHead>Parceiro</RecordHead>
					<RecordHead numeric>Valor</RecordHead>
					<RecordHead numeric>Recebido</RecordHead>
					<RecordHead numeric>Falta</RecordHead>
					<RecordHead>NF</RecordHead>
					<RecordHead>Situação</RecordHead>
				</>
			}
		>
			{entries.map((entry) => (
				<EntryTableRow key={entry.id} clinic={clinic} entry={entry} hideWho={hideWho} />
			))}
		</RecordTable>
	);
}

function EntryTableRow({
	clinic,
	entry,
	hideWho,
}: {
	clinic: string;
	entry: EntryRow;
	hideWho: boolean;
}) {
	const what = entryWhat(entry);
	const link = (text: string) => (
		<Link
			{...rowLinkProps}
			to="/$clinic/lancamentos/$entryId"
			params={{ clinic, entryId: entry.id }}
			preload={false}
			className="font-medium underline-offset-4 hover:underline"
		>
			{text}
		</Link>
	);
	return (
		<LinkedRow>
			<TableCell className="tabular-nums">{formatDate(entry.date)}</TableCell>
			{hideWho ? null : (
				<TableCell className={NAME_CELL}>{link(entryWho(entry))}</TableCell>
			)}
			<TableCell className={TEXT_CELL}>
				{hideWho ? link(what ?? "Lançamento") : (what ?? "—")}
			</TableCell>
			<TableCell className={TEXT_CELL}>{entry.partnerName ?? "—"}</TableCell>
			<TableCell className={NUMERIC_CELL}>{formatBRL(entry.amountCents)}</TableCell>
			<TableCell className={NUMERIC_CELL}>
				{formatBRL(entry.settlement.receivedCents)}
			</TableCell>
			<TableCell className={NUMERIC_CELL}>
				<MissingAmount entry={entry} />
			</TableCell>
			<TableCell>{entry.hasInvoice ? "Sim" : "Não"}</TableCell>
			<TableCell>
				<SettlementBadge status={entry.settlement.status} />
			</TableCell>
		</LinkedRow>
	);
}

/** What is still to receive; "pago a mais" when more came in than the amount. */
function MissingAmount({ entry }: { entry: EntryRow }) {
	const { openCents, overpaidCents } = entry.settlement;
	if (overpaidCents > 0) {
		return (
			<span className="flex flex-col items-end">
				<span className="text-xs text-muted-foreground">pago a mais</span>
				{formatBRL(overpaidCents)}
			</span>
		);
	}
	return openCents > 0 ? formatBRL(openCents) : "—";
}

/**
 * Entries as cards on phones and tablets (`EntryList`) and as a table from
 * `lg` on (`EntryTable`): nine columns need a computer's width.
 *
 * Example: `<EntryRows clinic={clinic} entries={rows.visible} label="Lançamentos do mês" />`.
 */
export function EntryRows(props: {
	clinic: string;
	entries: EntryRow[];
	label: string;
	hideWho?: boolean;
}) {
	return (
		<WideOrStacked
			breakpoint="lg"
			wide={<EntryTable {...props} />}
			stacked={
				<EntryList
					clinic={props.clinic}
					entries={props.entries}
					hideWho={props.hideWho}
				/>
			}
		/>
	);
}
