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
	UnderName,
	WIDE_ONLY,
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
 * date, who paid (a link to the appointment, which the whole row opens too), the
 * procedure or description with the notes under it (cut at two lines, whole
 * in the tooltip and on the edit dialog), payment method, amount, its
 * commission, and the edit and delete buttons. On a tablet held upright the
 * procedure and the notes go under the name.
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
					<RecordHead className={WIDE_ONLY}>Procedimento / descrição</RecordHead>
					<RecordHead>
						Forma<span className="hidden lg:inline"> de pagamento</span>
					</RecordHead>
					<RecordHead numeric>Valor</RecordHead>
					<RecordHead numeric>Comissão</RecordHead>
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
						<UnderNameLines receipt={receipt} />
					</TableCell>
					<TableCell className={`${TEXT_CELL} ${WIDE_ONLY}`}>
						<WhatAndNotes receipt={receipt} />
					</TableCell>
					<TableCell className={TEXT_CELL}>{methodText(receipt)}</TableCell>
					<TableCell className={`${NUMERIC_CELL} font-medium`}>
						{formatBRL(receipt.amountCents)}
					</TableCell>
					<TableCell className={NUMERIC_CELL}>
						{formatBRL(receipt.commissionCents)}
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
	const what = receiptWhat(receipt.source) ?? "—";
	return (
		<>
			<span className="line-clamp-2" title={what}>
				{what}
			</span>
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

/** The same two under the name, where they have no column. */
function UnderNameLines({ receipt }: { receipt: ReceiptRow }) {
	const what = receiptWhat(receipt.source);
	return (
		<>
			{what ? (
				<UnderName>
					<span className="line-clamp-2" title={what}>
						{what}
					</span>
				</UnderName>
			) : null}
			{receipt.notes ? (
				<UnderName className="italic">
					<span className="line-clamp-2" title={receipt.notes}>
						{receipt.notes}
					</span>
				</UnderName>
			) : null}
		</>
	);
}

/**
 * The receipts of the month as cards on phones (`ReceiptList` with the
 * appointment) and as a table from `md` on (`ReceiptTable`), with all its
 * columns from `lg` on.
 *
 * Example: `<ReceiptRows clinic={clinic} receipts={rows.visible} label="Recebimentos"
 * onEdit={dialogs.edit} onDelete={dialogs.remove} />`.
 */
export function ReceiptRows(props: ReceiptRowsProps) {
	return (
		<WideOrStacked
			breakpoint="md"
			wide={<ReceiptTable {...props} />}
			stacked={
				<ReceiptList
					clinic={props.clinic}
					receipts={props.receipts}
					showAppointment
					onEdit={props.onEdit}
					onDelete={props.onDelete}
				/>
			}
		/>
	);
}
