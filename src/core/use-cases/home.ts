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
import type { AppointmentListItem, Repositories } from "../ports/index.ts";
import { type AppointmentView, listOpenAppointments } from "./appointment-queries.ts";
import type { ClinicContext } from "./context.ts";
import { type FollowUpView, followUpViewer } from "./follow-ups.ts";
import { type ExpectedRevenueView, listExpectedRevenue } from "./other-revenues.ts";
import { getMonthlySummary } from "./summaries.ts";

/* The home screen, which reads across appointments, follow-ups and revenue. */

/** How many upcoming visits and how many charges the home lists. */
export const HOME_LIST_SHOWN = 5;

type UpcomingRepos = Pick<Repositories, "appointments" | "followUps">;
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
}

/** Money to receive: the balance of an appointment, or other revenue expected. */
export type OpenCharge = { date: IsoDate; overdue: boolean; amountCents: Cents } & (
	| { of: "appointment"; appointment: AppointmentView }
	| { of: "other"; revenue: ExpectedRevenueView }
);

export interface HomeOverview {
	today: IsoDate;
	/** The clinic's current month: the same figures as its Resumo. */
	month: { month: YearMonth; netProfitCents: Cents; appointmentCount: number };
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

function visitOfAppointment(appointment: AppointmentListItem): UpcomingVisit {
	const { id, date, patientId, patientName, patientActive } = appointment;
	return {
		of: "appointment",
		id,
		date,
		patientId,
		patientName,
		patientActive,
		// The list of appointments does not read the contact.
		patientHint: null,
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
	const visits = mergeUpcoming([
		...appointments.map(visitOfAppointment),
		...followUps
			.map(followUpViewer(context))
			.flatMap((followUp) =>
				followUp.dueDate === null ? [] : [visitOfFollowUp(followUp, followUp.dueDate)],
			),
	]);
	return { today, alertDays, visits };
}

function chargeOfAppointment(appointment: AppointmentView): OpenCharge {
	return {
		of: "appointment",
		date: appointment.date,
		overdue: false,
		amountCents: appointment.settlement.openCents,
		appointment,
	};
}

function chargeOfRevenue(revenue: ExpectedRevenueView): OpenCharge {
	const { expectedDate: date, overdue, amountCents } = revenue;
	return { of: "other", date, overdue, amountCents, revenue };
}

/** The totals of every charge and the first ones, in the order they are listed. */
async function openCharges(
	repos: Pick<Repositories, "appointments" | "otherRevenues">,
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
	]);
	return {
		...chargeTotals(open.total, expected.items),
		items: items.slice(0, HOME_LIST_SHOWN),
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
	const [summary, { today, alertDays, visits }, charges] = await Promise.all([
		getMonthlySummary(repos, context),
		listUpcomingVisits(repos, context),
		openCharges(repos, context),
	]);
	const hasNothingToShow = visits.length === 0 && charges.count === 0;
	return {
		today,
		month: {
			month: summary.month,
			netProfitCents: summary.netProfitCents,
			appointmentCount: summary.appointmentCount,
		},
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
