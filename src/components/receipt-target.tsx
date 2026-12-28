import { useState } from "react";
import { nettedBalanceCents } from "../core/domain/appointment.ts";
import { formatDate, type IsoDate } from "../core/domain/dates.ts";
import { type Cents, formatBRL } from "../core/domain/money.ts";
import { signInUnlessDeclined } from "../lib/session-gate.ts";
import { findOpenAppointments } from "../server/appointments.functions.ts";
import { signInFetch } from "../server/sign-in-fetch.ts";
import type { AppointmentRow } from "./appointment-list.tsx";
import { SearchPicker } from "./search-picker.tsx";

/** The appointment a receipt goes to, as the receipt dialog needs it. */
export interface ReceiptTarget {
	id: string;
	/** The patient. */
	who: string;
	date: IsoDate;
	/**
	 * Amount minus everything received, not counting the receipt being edited;
	 * negative when the appointment is already overpaid.
	 */
	balanceCents: Cents;
}

/** The balance of a listed appointment, as a target for a new receipt. */
export function receiptTargetOf(appointment: AppointmentRow): ReceiptTarget {
	return {
		id: appointment.id,
		who: appointment.patientName,
		date: appointment.date,
		balanceCents: nettedBalanceCents(appointment.settlement),
	};
}

function balanceText(balanceCents: Cents): string {
	return balanceCents < 0
		? `pago a mais ${formatBRL(-balanceCents)}`
		: `saldo ${formatBRL(balanceCents)}`;
}

/** The appointment of the receipt when it is already decided (detail page, edit). */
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

interface OpenAppointment extends AppointmentRow {
	target: ReceiptTarget;
}

/**
 * Picks one of the appointments that still have a balance, of any month, searching
 * by patient.
 *
 * Example: `<OpenAppointmentPicker clinic={clinic} selected={target} onSelect={setTarget} />`.
 */
export function OpenAppointmentPicker({
	clinic,
	selected,
	onSelect,
}: {
	clinic: string;
	selected: ReceiptTarget | null;
	onSelect: (target: ReceiptTarget | null) => void;
}) {
	const [picked, setPicked] = useState<OpenAppointment | null>(null);

	async function search(query: string, asked: boolean): Promise<OpenAppointment[]> {
		const found = await findOpenAppointments({
			data: { clinicSlug: clinic, input: { query, limit: 8 } },
			fetch: asked ? undefined : signInFetch({ signIn: signInUnlessDeclined }),
		});
		return found.appointments.map((appointment) => ({
			...appointment,
			target: receiptTargetOf(appointment),
		}));
	}

	return (
		<SearchPicker
			id="receipt-appointment"
			placeholder="Nome do paciente"
			selected={selected ? picked : null}
			onSelect={(appointment) => {
				setPicked(appointment);
				onSelect(appointment?.target ?? null);
			}}
			search={search}
			itemKey={(appointment) => appointment.id}
			renderItem={(appointment) => <OpenAppointmentLine appointment={appointment} />}
			emptyText="Nenhum atendimento em aberto encontrado."
			missingText="Escolha o atendimento."
		/>
	);
}

function OpenAppointmentLine({ appointment }: { appointment: OpenAppointment }) {
	const details = [formatDate(appointment.date), appointment.procedureName]
		.filter(Boolean)
		.join(" · ");
	return (
		<span className="flex flex-col break-words">
			<span className="font-medium">{appointment.target.who}</span>
			<span className="text-muted-foreground">
				{details} · {balanceText(appointment.target.balanceCents)}
			</span>
		</span>
	);
}
