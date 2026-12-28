import { Link } from "@tanstack/react-router";
import type { Settlement } from "../core/domain/appointment.ts";
import { formatDate, type IsoDate } from "../core/domain/dates.ts";
import type { InvoiceState } from "../core/domain/invoice.ts";
import { type Cents, formatBRL } from "../core/domain/money.ts";
import { SettlementBadge } from "./status-badge.tsx";

/** What the lists show of an appointment (a subset of the use cases' `AppointmentView`). */
export interface AppointmentRow {
	id: string;
	date: IsoDate;
	patientName: string;
	procedureName: string | null;
	partnerName: string | null;
	invoiceState: InvoiceState;
	amountCents: Cents;
	settlement: Settlement;
}

/** What is said of the invoice beside other words; nothing without one. */
export const INVOICE_TEXT: Record<InvoiceState, string | null> = {
	none: null,
	pending: "NF\u00a0a\u00a0emitir",
	issued: "NF\u00a0emitida",
};

/**
 * Received so far and what is missing, or what was paid beyond the amount.
 *
 * Example: `settlementText(settlement(10_000, 12_000))` →
 * `"Recebido R$ 120,00 · pago a mais R$ 20,00"`.
 */
export function settlementText(settled: Settlement): string {
	const { receivedCents, openCents, overpaidCents } = settled;
	if (receivedCents <= 0) return "Nada recebido";
	const received = `Recebido ${formatBRL(receivedCents)}`;
	if (overpaidCents > 0) return `${received} · pago a mais ${formatBRL(overpaidCents)}`;
	return openCents > 0 ? `${received} · falta ${formatBRL(openCents)}` : received;
}

/** The note under an "Em aberto" total when something was paid beyond the amount. */
export function overpaidNote(overpaidCents: Cents): string | undefined {
	return overpaidCents > 0 ? `pago a mais ${formatBRL(overpaidCents)}` : undefined;
}

/**
 * Appointments as a list of links to their detail: date, patient,
 * procedure, partner and invoice, amount, received and the
 * status badge (the phone's form; wide screens use `AppointmentTable` where the
 * list can be long). The rows do not preload the detail on hover or touch: a
 * list has dozens of them.
 *
 * Example: `<AppointmentList clinic="exemplo" appointments={month.appointments} />`.
 */
export function AppointmentList({
	clinic,
	appointments,
	hideWho = false,
}: {
	clinic: string;
	appointments: AppointmentRow[];
	/** On a patient's own page the name would only repeat. */
	hideWho?: boolean;
}) {
	return (
		<ul className="divide-y rounded-lg border">
			{appointments.map((appointment) => (
				<li key={appointment.id}>
					<Link
						to="/$clinic/atendimentos/$appointmentId"
						params={{ clinic, appointmentId: appointment.id }}
						preload={false}
						className="flex min-h-14 items-center justify-between gap-3 px-4 py-2 hover:bg-accent"
					>
						<AppointmentRowText appointment={appointment} hideWho={hideWho} />
						<span className="flex shrink-0 flex-col items-end gap-1">
							<span className="font-medium tabular-nums">
								{formatBRL(appointment.amountCents)}
							</span>
							<SettlementBadge status={appointment.settlement.status} />
						</span>
					</Link>
				</li>
			))}
		</ul>
	);
}

function AppointmentRowText({
	appointment,
	hideWho,
}: {
	appointment: AppointmentRow;
	hideWho: boolean;
}) {
	const what = appointment.procedureName;
	const title = hideWho ? (what ?? "Atendimento") : appointment.patientName;
	const details = [
		formatDate(appointment.date),
		hideWho ? null : what,
		appointment.partnerName,
		INVOICE_TEXT[appointment.invoiceState],
	].filter(Boolean);
	return (
		<span className="flex min-w-0 flex-col gap-0.5">
			<span className="font-medium break-words">{title}</span>
			<span className="text-sm break-words text-muted-foreground">
				{details.join(" · ")}
			</span>
			<span className="text-sm text-muted-foreground tabular-nums">
				{settlementText(appointment.settlement)}
			</span>
		</span>
	);
}
