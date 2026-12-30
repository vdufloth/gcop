import type { IsoDate, YearMonth } from "../domain/dates.ts";
import { OPEN_FOLLOW_UP_STATUSES } from "../domain/follow-up.ts";
import {
	type ChargeTotals,
	chargeTotals,
	mergeUpcoming,
	orderCharges,
	type UpcomingVisit,
	upcomingWindow,
} from "../domain/home.ts";
import type { Cents } from "../domain/money.ts";
import { patientHint } from "../domain/patient.ts";
import type { AppointmentListItem, Repositories } from "../ports/index.ts";
import { type AppointmentView, listOpenAppointments } from "./appointment-queries.ts";
import type { ClinicContext } from "./context.ts";
import { type FollowUpView, followUpViewer } from "./follow-ups.ts";
import { type ExpectedRevenueView, listExpectedRevenue } from "./other-revenues.ts";
import { getMonthlySummary } from "./summaries.ts";

/* The home screen, which reads across appointments, follow-ups and revenue. */

/** How many upcoming visits and how many charges the home lists. */
export const HOME_LIST_SHOWN = 5;

type UpcomingRepos = Pick<Repositories, "appointments" | "followUps" | "patients">;
type HomeRepos = UpcomingRepos &
	Pick<
		Repositories,
		"receipts" | "invoices" | "expenses" | "chartOfAccounts" | "otherRevenues"
	>;

export interface UpcomingVisits {
	today: IsoDate;
	/** The clinic's alert window, in days. */
	alertDays: number;
	/** The soonest first. */
	visits: UpcomingVisit[];
	/** The ones of `visits` due today that are follow-ups, for "Compareceu". */
	dueToday: FollowUpView[];
}

/** Money to receive: the balance of an appointment, or other revenue expected. */
export type OpenCharge = { date: IsoDate; overdue: boolean; amountCents: Cents } & (
	| {
			of: "appointment";
			appointment: AppointmentView;
			/** Guardian or birth date, to tell patients of the same name apart. */
			patientHint: string | null;
	  }
	| { of: "other"; revenue: ExpectedRevenueView }
);

/** The home's figures of one month: the same as its Resumo. */
export interface HomeMonth {
	month: YearMonth;
	netProfitCents: Cents;
	appointmentCount: number;
}

export interface HomeOverview {
	today: IsoDate;
	/** The clinic's current month. */
	month: HomeMonth;
	upcoming: {
		alertDays: number;
		count: number;
		todayCount: number;
		/** The first `HOME_LIST_SHOWN`. */
		visits: UpcomingVisit[];
	};
	charges: ChargeTotals & {
		/** The first `HOME_LIST_SHOWN`, overdue ones before the others. */
		items: OpenCharge[];
	};
	/** No appointment, follow-up or other revenue of any date: the home shows where to start. */
	isNew: boolean;
}

function visitOfFollowUp(followUp: FollowUpView, dueDate: IsoDate): UpcomingVisit {
	const { id, patientId, patientName, patientActive, patientHint, whatsAppUrl } =
		followUp;
	return {
		of: "followUp",
		id,
		date: dueDate,
		status: followUp.status,
		patientId,
		patientName,
		patientActive,
		patientHint,
		whatsAppUrl,
	};
}

type Hints = ReadonlyMap<string, string | null>;

/** What tells each of these patients from a homonym, by the patient's id. */
async function hintsOf(
	repos: Pick<Repositories, "patients">,
	context: ClinicContext,
	appointments: readonly { patientId: string }[],
): Promise<Hints> {
	const ids = [...new Set(appointments.map(({ patientId }) => patientId))];
	const found = await repos.patients.identitiesOf(context.clinic.id, ids);
	return new Map(found.map((patient) => [patient.id, patientHint(patient)]));
}

function visitOfAppointment(
	appointment: AppointmentListItem,
	hints: Hints,
): UpcomingVisit {
	const { id, date, patientId, patientName, patientActive } = appointment;
	return {
		of: "appointment",
		id,
		date,
		patientId,
		patientName,
		patientActive,
		patientHint: hints.get(patientId) ?? null,
		// The list of appointments does not read the contact.
		whatsAppUrl: null,
		procedureName: appointment.procedureName,
		partnerName: appointment.partnerName,
	};
}

/**
 * Who comes in the next days, within the clinic's alert window: open
 * follow-ups due from today on and appointments dated from tomorrow on. The
 * same patient on the same day counts once (`mergeUpcoming`).
 *
 * Example: `(await listUpcomingVisits(repos, context)).visits[0]?.date` → `"2027-03-15"`.
 */
export async function listUpcomingVisits(
	repos: UpcomingRepos,
	context: ClinicContext,
): Promise<UpcomingVisits> {
	const { today, clinic } = context;
	const alertDays = clinic.followUpAlertDays;
	const window = upcomingWindow(today, alertDays);
	const [followUps, appointments] = await Promise.all([
		repos.followUps.list(clinic.id, {
			statuses: OPEN_FOLLOW_UP_STATUSES,
			dueWithin: window.followUps,
			order: "due",
		}),
		repos.appointments.list(clinic.id, { ...window.appointments, order: "oldest" }),
	]);
	const hints = await hintsOf(repos, context, appointments);
	const planned = followUps.map(followUpViewer(context));
	const visits = mergeUpcoming([
		...appointments.map((appointment) => visitOfAppointment(appointment, hints)),
		...planned.flatMap((followUp) =>
			followUp.dueDate === null ? [] : [visitOfFollowUp(followUp, followUp.dueDate)],
		),
	]);
	const shown = new Set(visits.map((visit) => visit.id));
	const dueToday = planned.filter(
		(followUp) => followUp.dueDate === today && shown.has(followUp.id),
	);
	return { today, alertDays, visits, dueToday };
}

function chargeOfAppointment(appointment: AppointmentView): OpenCharge {
	return {
		of: "appointment",
		date: appointment.date,
		overdue: false,
		amountCents: appointment.settlement.openCents,
		appointment,
		patientHint: null,
	};
}

function chargeOfRevenue(revenue: ExpectedRevenueView): OpenCharge {
	const { expectedDate: date, overdue, amountCents } = revenue;
	return { of: "other", date, overdue, amountCents, revenue };
}

/** The totals of every charge and the first ones, in the order they are listed. */
async function openCharges(
	repos: Pick<Repositories, "appointments" | "otherRevenues" | "patients">,
	context: ClinicContext,
): Promise<HomeOverview["charges"]> {
	// The oldest appointments are enough: no later one can come before them.
	const [open, expected] = await Promise.all([
		listOpenAppointments(repos, context, { limit: HOME_LIST_SHOWN }),
		listExpectedRevenue(repos, context),
	]);
	const items = orderCharges([
		...open.appointments.map(chargeOfAppointment),
		...expected.items.map(chargeOfRevenue),
	]).slice(0, HOME_LIST_SHOWN);
	const appointments = items.flatMap((item) =>
		item.of === "appointment" ? [item.appointment] : [],
	);
	const hints = await hintsOf(repos, context, appointments);
	return {
		...chargeTotals(open.total, expected.items),
		items: items.map((item) =>
			item.of === "appointment"
				? { ...item, patientHint: hints.get(item.appointment.patientId) ?? null }
				: item,
		),
	};
}

/**
 * Whether the clinic has any record the home could have shown, of any date
 * and situation: a received revenue or an undated follow-up counts too.
 */
async function hasStarted(repos: HomeRepos, clinicId: string): Promise<boolean> {
	const [appointments, followUps, revenue] = await Promise.all([
		repos.appointments.hasAny(clinicId),
		repos.followUps.count(clinicId, {}),
		repos.otherRevenues.hasAny(clinicId),
	]);
	return appointments || followUps > 0 || revenue;
}

/**
 * The figures the home shows of one month (default: the clinic's current
 * month), to compare it with others without leaving the screen.
 *
 * Example: `(await getHomeMonth(repos, context, { month: "2027-02" })).appointmentCount` → `12`.
 */
export async function getHomeMonth(
	repos: Parameters<typeof getMonthlySummary>[0],
	context: ClinicContext,
	rawInput?: unknown,
): Promise<HomeMonth> {
	const { month, netProfitCents, appointmentCount } = await getMonthlySummary(
		repos,
		context,
		rawInput,
	);
	return { month, netProfitCents, appointmentCount };
}

/**
 * Everything the home screen shows: the month's net profit and number of
 * appointments, who comes in the next days and what is still to be received,
 * of any month.
 *
 * Example: `(await getHomeOverview(repos, context)).charges.totalCents` → `307_777`.
 */
export async function getHomeOverview(
	repos: HomeRepos,
	context: ClinicContext,
): Promise<HomeOverview> {
	const [month, { today, alertDays, visits }, charges] = await Promise.all([
		getHomeMonth(repos, context),
		listUpcomingVisits(repos, context),
		openCharges(repos, context),
	]);
	const hasNothingToShow = visits.length === 0 && charges.count === 0;
	return {
		today,
		month,
		upcoming: {
			alertDays,
			count: visits.length,
			todayCount: visits.filter((visit) => visit.date === today).length,
			visits: visits.slice(0, HOME_LIST_SHOWN),
		},
		charges,
		isNew: hasNothingToShow && !(await hasStarted(repos, context.clinic.id)),
	};
}
