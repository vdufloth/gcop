import {
	type Forecast,
	forecast,
	type Settlement,
	settlement,
} from "../domain/appointment.ts";
import { firstDayOf, lastDayOf, type YearMonth } from "../domain/dates.ts";
import {
	type InvoiceState,
	invoiceState,
	invoiceTotals,
	missingInvoiceCents,
} from "../domain/invoice.ts";
import type { Cents } from "../domain/money.ts";
import { searchKey } from "../domain/text.ts";
import { type AppointmentTotals, appointmentTotals } from "../domain/totals.ts";
import type {
	AppointmentListItem,
	InvoiceListItem,
	Repositories,
} from "../ports/index.ts";
import {
	appointmentIdInput,
	listAppointmentsInput,
	listAppointmentsOfInput,
	listOpenAppointmentsInput,
} from "./appointment-inputs.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import { type FollowUpView, followUpViewer } from "./follow-ups.ts";
import { type ReceiptView, receiptView } from "./receipts.ts";
import { currentMonth } from "./shared.ts";

/* Reading appointments. Writing them is in `appointment-commands.ts`. */

type ReadRepos = Pick<
	Repositories,
	"appointments" | "receipts" | "invoices" | "followUps"
>;

export const APPOINTMENT_NOT_FOUND = "Atendimento não encontrado.";

/** An appointment with the names it points to, its settlement and where its invoice stands. */
export interface AppointmentView extends AppointmentListItem {
	settlement: Settlement;
	invoiceState: InvoiceState;
}

export type { AppointmentTotals } from "../domain/totals.ts";

export interface AppointmentMonth {
	month: YearMonth;
	/** The partner filter that was applied; null when none (or an unknown id). */
	partnerId: string | null;
	/** Newest first, after the filters. */
	appointments: AppointmentView[];
	/** Totals of the listed appointments (the whole month when there is no filter). */
	totals: AppointmentTotals;
}

export interface AppointmentDetail {
	appointment: AppointmentView;
	forecast: Forecast;
	/** Oldest first. */
	receipts: ReceiptView[];
	/** Oldest first. */
	invoices: InvoiceListItem[];
	/** Marked as having an invoice and not invoiced yet; 0 when nothing is missing. */
	missingInvoiceCents: Cents;
	/** Follow-ups that came from the appointment, newest first; with receipts, they block deleting it. */
	followUps: FollowUpView[];
}

export interface OpenAppointments {
	/** Oldest first, at most the limit asked. */
	appointments: AppointmentView[];
	hasMore: boolean;
	/** Every appointment with a balance that matches the search, listed or not. */
	total: { count: number; openCents: Cents };
}

export function appointmentView(appointment: AppointmentListItem): AppointmentView {
	return {
		...appointment,
		settlement: settlement(appointment.amountCents, appointment.receivedCents),
		invoiceState: invoiceState(appointment, appointment.invoicedCents),
	};
}

/** The partner to filter by, or undefined when the id is not of this clinic. */
async function knownPartnerId(
	repos: Pick<Repositories, "partners">,
	clinicId: string,
	partnerId: string | undefined,
): Promise<string | undefined> {
	if (partnerId === undefined) return undefined;
	const partner = await repos.partners.findById(clinicId, partnerId);
	return partner?.id;
}

/**
 * Appointments of a month (by appointment date; default: the clinic's current month),
 * newest first, optionally filtered by settlement status and partner. A
 * partner id the clinic does not have is ignored, and the answer says so
 * (`partnerId: null`), so the screen shows the filter that was really applied.
 *
 * Example: `listAppointments(repos, context, { month: "2027-03", status: "open" })`.
 */
export async function listAppointments(
	repos: Pick<Repositories, "appointments" | "partners">,
	context: ClinicContext,
	rawInput?: unknown,
): Promise<AppointmentMonth> {
	const { status, ...input } = listAppointmentsInput.parse(rawInput);
	const month = input.month ?? currentMonth(context);
	const clinicId = context.clinic.id;
	const partnerId = await knownPartnerId(repos, clinicId, input.partnerId);
	const found = await repos.appointments.list(clinicId, {
		from: firstDayOf(month),
		to: lastDayOf(month),
		partnerId,
		order: "newest",
	});
	const appointments = found
		.map(appointmentView)
		.filter(
			(appointment) => status === undefined || appointment.settlement.status === status,
		);
	return {
		month,
		partnerId: partnerId ?? null,
		appointments,
		totals: appointmentTotals(appointments),
	};
}

/**
 * Every appointment of one patient, newest first.
 *
 * Example: `listAppointmentsOf(repos, context, { patientId })`.
 */
export async function listAppointmentsOf(
	repos: Pick<Repositories, "appointments">,
	context: ClinicContext,
	rawInput: unknown,
): Promise<AppointmentView[]> {
	const { patientId } = listAppointmentsOfInput.parse(rawInput);
	const found = await repos.appointments.list(context.clinic.id, {
		patientId,
		order: "newest",
	});
	return found.map(appointmentView);
}

/**
 * Appointments of any month that still have a balance to receive (open and
 * partial; paid and overpaid ones are out), oldest first, optionally narrowed
 * by the patient's name (case and accents are ignored). The
 * database filters and cuts the list; `hasMore` tells it was cut at `limit`,
 * and `total` covers every match.
 *
 * Example: `listOpenAppointments(repos, context, { query: "paciente", limit: 10 })`.
 */
export async function listOpenAppointments(
	repos: Pick<Repositories, "appointments">,
	context: ClinicContext,
	rawInput?: unknown,
): Promise<OpenAppointments> {
	const { query, limit } = listOpenAppointmentsInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const nameTerm = searchKey(query);
	const [found, total] = await Promise.all([
		repos.appointments.list(clinicId, {
			withBalance: true,
			nameTerm,
			order: "oldest",
			limit: limit + 1,
		}),
		repos.appointments.openBalance(clinicId, nameTerm),
	]);
	return {
		appointments: found.slice(0, limit).map(appointmentView),
		hasMore: found.length > limit,
		total,
	};
}

/** One appointment with its forecast, settlement, receipts, invoices and follow-ups, in four reads. */
export async function getAppointment(
	repos: ReadRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<AppointmentDetail> {
	const { id } = appointmentIdInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const appointment = await repos.appointments.findListItem(clinicId, id);
	if (!appointment) throw new DomainError("not_found", APPOINTMENT_NOT_FOUND);
	const [receipts, invoices, followUps] = await Promise.all([
		repos.receipts.list(clinicId, { appointmentId: id }),
		repos.invoices.list(clinicId, { of: "appointment", appointmentId: id }),
		repos.followUps.list(clinicId, { appointmentId: id, order: "created" }),
	]);
	return {
		appointment: appointmentView(appointment),
		forecast: forecast(appointment),
		receipts: receipts.map(receiptView),
		invoices,
		missingInvoiceCents: missingInvoiceCents(
			appointment,
			invoiceTotals(invoices).invoicedCents,
		),
		followUps: followUps.map(followUpViewer(context)),
	};
}
