import type { Appointment } from "../domain/appointment.ts";
import type { IsoDate } from "../domain/dates.ts";
import type { Cents } from "../domain/money.ts";

export interface NewAppointment extends Appointment {
	patientId: string;
	procedureId: string | null;
	notes: string | null;
}

/** An appointment as stored. `version` starts at 1 and grows by one on every edit. */
export interface AppointmentRecord extends NewAppointment {
	version: number;
}

/**
 * What an edit may change. The frozen tax rate is left out on purpose: it
 * never changes after the appointment is created.
 */
export type AppointmentChanges = Omit<NewAppointment, "id" | "taxRateBps">;

/** An appointment with the names of what it points to and what was received and invoiced so far. */
export interface AppointmentListItem extends AppointmentRecord {
	patientName: string;
	/** False: the patient was deactivated. */
	patientActive: boolean;
	procedureName: string | null;
	partnerName: string | null;
	receivedCents: Cents;
	/** What its invoices add up to. */
	invoicedCents: Cents;
}

export interface AppointmentFilter {
	/** Appointment date within [from, to]; both or neither. */
	from?: IsoDate;
	to?: IsoDate;
	partnerId?: string;
	patientId?: string;
	/** Only appointments whose amount is greater than what was received. */
	withBalance?: boolean;
	/**
	 * Part of the patient's name, already normalized with
	 * `searchKey`; empty or absent matches everyone.
	 */
	nameTerm?: string;
	/** At most this many appointments. */
	limit?: number;
	/** By appointment date. */
	order: "newest" | "oldest";
}

/**
 * An appointment as far as statements and transfers need it: amounts, partner,
 * procedure and the total received, without any name.
 */
export type StatementAppointment = Pick<
	AppointmentRecord,
	"id" | "date" | "partnerId" | "procedureId" | "amountCents" | "materialCents"
> & {
	/** Everything received for the appointment so far, in any month. */
	receivedCents: Cents;
};

/** Count and sum of the balances of the appointments that still have one. */
export interface OpenBalance {
	count: number;
	openCents: Cents;
}

/** The date of a patient's latest appointment. */
export interface LastAppointment {
	patientId: string;
	date: IsoDate;
}

export interface AppointmentRepository {
	/**
	 * Stores a new appointment at version 1. An id already in use (by this clinic or
	 * any other) is refused with a `DomainError`.
	 */
	insert(clinicId: string, appointment: NewAppointment): Promise<void>;
	findById(clinicId: string, appointmentId: string): Promise<AppointmentRecord | null>;
	findListItem(
		clinicId: string,
		appointmentId: string,
	): Promise<AppointmentListItem | null>;
	list(clinicId: string, filter: AppointmentFilter): Promise<AppointmentListItem[]>;
	/**
	 * The appointments dated within [from, to] as statements read them: no name
	 * joins, and the total received summed only for those appointments. Oldest first.
	 */
	listForStatement(
		clinicId: string,
		period: { from: IsoDate; to: IsoDate },
	): Promise<StatementAppointment[]>;
	/**
	 * For each of the patients that has one, the date of the latest appointment
	 * dated up to `onOrBefore`; in one query, for a page of a list.
	 */
	lastAppointments(
		clinicId: string,
		patientIds: readonly string[],
		onOrBefore: IsoDate,
	): Promise<LastAppointment[]>;
	/** Whether the clinic has ever registered an appointment. */
	hasAny(clinicId: string): Promise<boolean>;
	/** Totals of every appointment with a balance, optionally narrowed by name. */
	openBalance(clinicId: string, nameTerm: string): Promise<OpenBalance>;
	/**
	 * Writes the changes only if the appointment is still at `expectedVersion`, and
	 * moves it to the next one. False: nothing was written (someone else edited).
	 */
	update(
		clinicId: string,
		appointmentId: string,
		changes: AppointmentChanges,
		expectedVersion: number,
	): Promise<boolean>;
	delete(clinicId: string, appointmentId: string): Promise<void>;
}
