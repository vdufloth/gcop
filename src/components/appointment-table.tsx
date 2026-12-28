import { Link } from "@tanstack/react-router";
import { formatDate } from "../core/domain/dates.ts";
import type { InvoiceState } from "../core/domain/invoice.ts";
import { formatBRL } from "../core/domain/money.ts";
import {
	AppointmentList,
	type AppointmentRow,
	INVOICE_TEXT,
} from "./appointment-list.tsx";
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
import { SettlementBadge } from "./status-badge.tsx";
import { TableCell } from "./ui/table.tsx";
import { WideOrStacked } from "./wide-table.tsx";

/** The words of the "NF" column. */
const INVOICE_COLUMN: Record<InvoiceState, string> = {
	none: "Não",
	pending: "A emitir",
	issued: "Emitida",
};

/**
 * Appointments as a table (the wide screens of `AppointmentList`): date, patient,
 * procedure, partner, amount, received, what is missing (or paid beyond),
 * invoice and status. On a tablet held upright, five columns: procedure, partner
 * and invoice go under the name, and "Recebido" is left out. The whole row opens
 * the appointment; its link is the name.
 *
 * Example: `<AppointmentTable clinic="exemplo" appointments={rows.visible} label="Atendimentos do mês" />`.
 */
export function AppointmentTable({
	clinic,
	appointments,
	label,
}: {
	clinic: string;
	appointments: AppointmentRow[];
	label: string;
}) {
	return (
		<RecordTable
			label={label}
			head={
				<>
					<RecordHead>Data</RecordHead>
					<RecordHead>Paciente</RecordHead>
					<RecordHead className={WIDE_ONLY}>Procedimento</RecordHead>
					<RecordHead className={WIDE_ONLY}>Parceiro</RecordHead>
					<RecordHead numeric>Valor</RecordHead>
					<RecordHead numeric className={WIDE_ONLY}>
						Recebido
					</RecordHead>
					<RecordHead numeric>Falta</RecordHead>
					<RecordHead className={WIDE_ONLY}>NF</RecordHead>
					<RecordHead>Situação</RecordHead>
				</>
			}
		>
			{appointments.map((appointment) => (
				<AppointmentTableRow
					key={appointment.id}
					clinic={clinic}
					appointment={appointment}
				/>
			))}
		</RecordTable>
	);
}

function AppointmentTableRow({
	clinic,
	appointment,
}: {
	clinic: string;
	appointment: AppointmentRow;
}) {
	const { procedureName, partnerName, invoiceState } = appointment;
	const underName = [
		procedureName ?? "Sem procedimento",
		partnerName,
		INVOICE_TEXT[invoiceState],
	];
	return (
		<LinkedRow>
			<TableCell className="tabular-nums">{formatDate(appointment.date)}</TableCell>
			<TableCell className={NAME_CELL}>
				<Link
					{...rowLinkProps}
					to="/$clinic/atendimentos/$appointmentId"
					params={{ clinic, appointmentId: appointment.id }}
					preload={false}
					className="font-medium underline-offset-4 hover:underline"
				>
					{appointment.patientName}
				</Link>
				<UnderName>{underName.filter(Boolean).join(" · ")}</UnderName>
			</TableCell>
			<TableCell className={`${TEXT_CELL} ${WIDE_ONLY}`}>
				{procedureName ?? "—"}
			</TableCell>
			<TableCell className={`${TEXT_CELL} ${WIDE_ONLY}`}>
				{partnerName ?? "—"}
			</TableCell>
			<TableCell className={NUMERIC_CELL}>
				{formatBRL(appointment.amountCents)}
			</TableCell>
			<TableCell className={`${NUMERIC_CELL} ${WIDE_ONLY}`}>
				{formatBRL(appointment.settlement.receivedCents)}
			</TableCell>
			<TableCell className={NUMERIC_CELL}>
				<MissingAmount appointment={appointment} />
			</TableCell>
			<TableCell className={WIDE_ONLY}>{INVOICE_COLUMN[invoiceState]}</TableCell>
			<TableCell>
				<SettlementBadge status={appointment.settlement.status} />
			</TableCell>
		</LinkedRow>
	);
}

/** What is still to receive; "pago a mais" when more came in than the amount. */
function MissingAmount({ appointment }: { appointment: AppointmentRow }) {
	const { openCents, overpaidCents } = appointment.settlement;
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
 * Appointments as cards on phones (`AppointmentList`) and as a table from `md` on
 * (`AppointmentTable`), with all its columns from `lg` on.
 *
 * Example: `<AppointmentRows clinic={clinic} appointments={rows.visible} label="Atendimentos do mês" />`.
 */
export function AppointmentRows(props: {
	clinic: string;
	appointments: AppointmentRow[];
	label: string;
}) {
	return (
		<WideOrStacked
			breakpoint="md"
			wide={<AppointmentTable {...props} />}
			stacked={
				<AppointmentList clinic={props.clinic} appointments={props.appointments} />
			}
		/>
	);
}
