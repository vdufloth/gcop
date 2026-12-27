import { formatDate } from "../core/domain/dates.ts";
import { formatBRL } from "../core/domain/money.ts";
import {
	methodText,
	ReceiptButtons,
	ReceiptList,
	type ReceiptRow,
	ReceiptWho,
} from "./receipt-list.tsx";
import { receiptWhat } from "./receipt-source.ts";
import {
	LinkedRow,
	NAME_CELL,
	NUMERIC_CELL,
	RecordHead,
	RecordTable,
	rowLinkProps,
	TEXT_CELL,
} from "./record-table.tsx";
import { TableCell } from "./ui/table.tsx";
import { WideOrStacked } from "./wide-table.tsx";

interface ReceiptRowsProps {
	clinic: string;
	receipts: ReceiptRow[];
	label: string;
	onEdit: (receipt: ReceiptRow) => void;
	onDelete: (receipt: ReceiptRow) => void;
}

/**
 * Receipts of the month as a table (the wide screens of the monthly list):
 * date, who paid (a link to the entry, which the whole row opens too), the
 * procedure or description with the notes under it (cut at two lines, whole
 * in the tooltip and on the edit dialog), payment method, amount, its tax,
 * commission and profit, and the edit and delete buttons. Ten columns did not
 * fit the content column of a computer with large amounts: the notes share
 * the procedure's.
 *
 * Example: `<ReceiptTable clinic={clinic} receipts={rows.visible} label="Recebimentos"
 * onEdit={dialogs.edit} onDelete={dialogs.remove} />`.
 */
export function ReceiptTable({
	clinic,
	receipts,
	label,
	onEdit,
	onDelete,
}: ReceiptRowsProps) {
	return (
		<RecordTable
			label={label}
			head={
				<>
					<RecordHead>Data</RecordHead>
					<RecordHead>Paciente / pagador</RecordHead>
					<RecordHead>Procedimento / descrição</RecordHead>
					<RecordHead>Forma de pagamento</RecordHead>
					<RecordHead numeric>Valor</RecordHead>
					<RecordHead numeric>Imposto</RecordHead>
					<RecordHead numeric>Comissão</RecordHead>
					<RecordHead numeric>Lucro</RecordHead>
					<RecordHead>
						<span className="sr-only">Ações</span>
					</RecordHead>
				</>
			}
		>
			{receipts.map((receipt) => (
				<LinkedRow
					// Other revenue has no page to open.
					className={receipt.source.of === "other" ? "cursor-default" : undefined}
					key={receipt.id}
				>
					<TableCell className="tabular-nums">{formatDate(receipt.date)}</TableCell>
					<TableCell className={NAME_CELL}>
						<ReceiptWho clinic={clinic} source={receipt.source} link={rowLinkProps} />
					</TableCell>
					<TableCell className={TEXT_CELL}>
						<WhatAndNotes receipt={receipt} />
					</TableCell>
					<TableCell className={TEXT_CELL}>{methodText(receipt)}</TableCell>
					<TableCell className={`${NUMERIC_CELL} font-medium`}>
						{formatBRL(receipt.amountCents)}
					</TableCell>
					<TableCell className={NUMERIC_CELL}>
						{formatBRL(receipt.breakdown.taxCents)}
					</TableCell>
					<TableCell className={NUMERIC_CELL}>
						{formatBRL(receipt.breakdown.commissionCents)}
					</TableCell>
					<TableCell className={NUMERIC_CELL}>
						{formatBRL(receipt.breakdown.profitCents)}
					</TableCell>
					<TableCell className="py-0 text-right">
						<ReceiptButtons receipt={receipt} onEdit={onEdit} onDelete={onDelete} />
					</TableCell>
				</LinkedRow>
			))}
		</RecordTable>
	);
}

/** The procedure or description, and the notes in grey under it. */
function WhatAndNotes({ receipt }: { receipt: ReceiptRow }) {
	return (
		<>
			<span className="block">{receiptWhat(receipt.source) ?? "—"}</span>
			{receipt.notes ? (
				<span
					className="line-clamp-2 text-xs text-muted-foreground"
					title={receipt.notes}
				>
					{receipt.notes}
				</span>
			) : null}
		</>
	);
}

/**
 * The receipts of the month as cards on phones and tablets (`ReceiptList`
 * with the entry) and as a table from `lg` on (`ReceiptTable`): ten columns
 * need a computer's width.
 *
 * Example: `<ReceiptRows clinic={clinic} receipts={rows.visible} label="Recebimentos"
 * onEdit={dialogs.edit} onDelete={dialogs.remove} />`.
 */
export function ReceiptRows(props: ReceiptRowsProps) {
	return (
		<WideOrStacked
			breakpoint="lg"
			wide={<ReceiptTable {...props} />}
			stacked={
				<ReceiptList
					clinic={props.clinic}
					receipts={props.receipts}
					showEntry
					onEdit={props.onEdit}
					onDelete={props.onDelete}
				/>
			}
		/>
	);
}
