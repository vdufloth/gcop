import { Link } from "@tanstack/react-router";
import { formatDate } from "../core/domain/dates.ts";
import { formatBRL } from "../core/domain/money.ts";
import { AppointmentList, type AppointmentRow } from "./appointment-list.tsx";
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
 * Appointments as a table (the wide screens of `AppointmentList`): date, patient or
 * payer, procedure or description, partner, amount, received, what is missing
 * (or paid beyond), invoice and status. The whole row opens the appointment; its
 * link is the name (or, with `hideWho`, what it was about).
 *
 * Example: `<AppointmentTable clinic="exemplo" appointments={rows.visible} label="Atendimentos do mês" />`.
 */
export function AppointmentTable({
	clinic,
	appointments,
	label,
	hideWho = false,
}: {
	clinic: string;
	appointments: AppointmentRow[];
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
					{hideWho ? null : <RecordHead>Paciente</RecordHead>}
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
			{appointments.map((appointment) => (
				<AppointmentTableRow
					key={appointment.id}
					clinic={clinic}
					appointment={appointment}
					hideWho={hideWho}
				/>
			))}
		</RecordTable>
	);
}

function AppointmentTableRow({
	clinic,
	appointment,
	hideWho,
}: {
	clinic: string;
	appointment: AppointmentRow;
	hideWho: boolean;
}) {
	const what = appointment.procedureName;
	const link = (text: string) => (
		<Link
			{...rowLinkProps}
			to="/$clinic/atendimentos/$appointmentId"
			params={{ clinic, appointmentId: appointment.id }}
			preload={false}
			className="font-medium underline-offset-4 hover:underline"
		>
			{text}
		</Link>
	);
	return (
		<LinkedRow>
			<TableCell className="tabular-nums">{formatDate(appointment.date)}</TableCell>
			{hideWho ? null : (
				<TableCell className={NAME_CELL}>{link(appointment.patientName)}</TableCell>
			)}
			<TableCell className={TEXT_CELL}>
				{hideWho ? link(what ?? "Atendimento") : (what ?? "—")}
			</TableCell>
			<TableCell className={TEXT_CELL}>{appointment.partnerName ?? "—"}</TableCell>
			<TableCell className={NUMERIC_CELL}>
				{formatBRL(appointment.amountCents)}
			</TableCell>
			<TableCell className={NUMERIC_CELL}>
				{formatBRL(appointment.settlement.receivedCents)}
			</TableCell>
			<TableCell className={NUMERIC_CELL}>
				<MissingAmount appointment={appointment} />
			</TableCell>
			<TableCell>{appointment.hasInvoice ? "Sim" : "Não"}</TableCell>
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
 * Appointments as cards on phones and tablets (`AppointmentList`) and as a table from
 * `lg` on (`AppointmentTable`): nine columns need a computer's width.
 *
 * Example: `<AppointmentRows clinic={clinic} appointments={rows.visible} label="Atendimentos do mês" />`.
 */
export function AppointmentRows(props: {
	clinic: string;
	appointments: AppointmentRow[];
	label: string;
	hideWho?: boolean;
}) {
	return (
		<WideOrStacked
			breakpoint="lg"
			wide={<AppointmentTable {...props} />}
			stacked={
				<AppointmentList
					clinic={props.clinic}
					appointments={props.appointments}
					hideWho={props.hideWho}
				/>
			}
		/>
	);
}
