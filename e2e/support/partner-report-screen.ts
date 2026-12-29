import type { Locator, Page } from "@playwright/test";
import { expect } from "@playwright/test";
import {
	monthSummary,
	partnerReport,
	type TransferKey,
	transferKeysOf,
	transferPaid,
} from "../model/calculator.ts";
import {
	APPOINTMENTS,
	CLINIC,
	type ModelAppointment,
	OTHER_REVENUES,
	PARTNERS,
	PATIENTS,
	PAYER,
	type PartnerKey,
	TODAY,
} from "../model/dataset.ts";
import { brDate, brl, monthName, percent } from "../model/money.ts";
import { escapeRegExp } from "./screen.ts";

/*
 * What the partner report shows, derived from the dataset and the calculator,
 * and how the specs reach it. Nothing here imports app code.
 */

export const REPORT_PATH = `/${CLINIC.slug}/relatorios/parceiro`;

/** Partner and month pairs that have something to show in the seeded data. */
export const STATEMENTS: { partner: PartnerKey; month: string }[] = [
	{ partner: "A", month: "2027-01" },
	{ partner: "A", month: "2027-02" },
	{ partner: "B", month: "2027-02" },
	{ partner: "A", month: "2027-03" },
	{ partner: "B", month: "2027-03" },
	{ partner: "C", month: "2027-03" },
];

export function partnerName(key: PartnerKey): string {
	const partner = PARTNERS.find((each) => each.key === key);
	if (!partner) throw new Error(`Unknown partner "${key}"; expected A, B or C.`);
	return partner.name;
}

/** "Paciente Teste" → "P. T.": how a hidden patient name is written. */
export function initialsOf(name: string): string {
	return name
		.split(/\s+/)
		.map((word) => `${word.slice(0, 1).toUpperCase()}.`)
		.join(" ");
}

function appointmentOf(key: string): ModelAppointment {
	const appointment = APPOINTMENTS.find((each) => each.key === key);
	if (!appointment)
		throw new Error(`Unknown appointment "${key}"; expected a key of APPOINTMENTS.`);
	return appointment;
}

/** Who an appointment's line is about: the patient, or the initials. */
function patientOf(appointment: ModelAppointment, initials: boolean): string {
	const patient = PATIENTS.find((each) => each.key === appointment.patient);
	if (!patient)
		throw new Error(`Appointment "${appointment.key}" has no patient in PATIENTS.`);
	return initials ? initialsOf(patient.name) : patient.name;
}

export interface ExpectedCommissionLine {
	receivedOn: string;
	billedTo: string;
	/** Procedure, or the description of other revenue; "—" in the table when there is none. */
	what: string | null;
	launchedOn: string;
	origin: string;
	received: string;
	rate: string;
	commission: string;
}

export interface ExpectedMaterialLine {
	launchedOn: string;
	billedTo: string;
	what: string | null;
	origin: string;
	material: string;
}

export interface ExpectedStatement {
	partner: string;
	month: string;
	commissions: ExpectedCommissionLine[];
	materials: ExpectedMaterialLine[];
	receivedTotal: string;
	commissionTotal: string;
	materialTotal: string;
	total: string;
}

function describe(appointment: ModelAppointment, initials: boolean) {
	return {
		billedTo: patientOf(appointment, initials),
		what: appointment.procedure ?? null,
		launchedOn: brDate(appointment.date),
		origin: `Atendimento de ${brDate(appointment.date)}`,
	};
}

/** A commission line's source: other revenue has a payer and no date of its own. */
function describeSource(key: string, initials: boolean) {
	const revenue = OTHER_REVENUES.find((each) => each.key === key);
	if (!revenue) return describe(appointmentOf(key), initials);
	return {
		billedTo: PAYER,
		what: revenue.description,
		launchedOn: "—",
		origin: "Outra receita",
	};
}

/**
 * A partner's statement as the screen writes it, text by text.
 *
 * Example: `expectedStatement("A", "2027-03").total` → "R$ 600,00".
 */
export function expectedStatement(
	partner: PartnerKey,
	month: string,
	initials = false,
): ExpectedStatement {
	const report = partnerReport(partner, month);
	const received = report.commissions.reduce((total, line) => total + line.amount, 0);
	return {
		partner: partnerName(partner),
		month,
		commissions: report.commissions.map((line) => ({
			...describeSource(line.key, initials),
			receivedOn: brDate(line.receivedOn),
			received: brl(line.amount),
			rate: percent(line.commissionBps),
			commission: brl(line.commission),
		})),
		materials: report.materials.map((line) => ({
			...describe(appointmentOf(line.appointment), initials),
			material: brl(line.amount),
		})),
		receivedTotal: brl(received),
		commissionTotal: brl(report.commissionTotal),
		materialTotal: brl(report.materialTotal),
		total: brl(report.total),
	};
}

export interface ExpectedPayment {
	/** What the badge says; null when nothing is owed. */
	badge: string | null;
	/** The payment, or the due date. */
	when: string;
	/** What the payment lacks or has beyond the month's total. */
	difference: string | null;
	/** The line on paper; `overviewPaper`, where "Todos os parceiros" words it otherwise. */
	paper: string;
	overviewPaper?: string;
}

/** How the screens and the paper word the payment of a partner's transfer. */
export function expectedPayment(partner: PartnerKey, month: string): ExpectedPayment {
	const { status, due, daysLate, paid, missing, excess } = transferPaid(partner, month);
	const total = brl(monthSummary(month).transfers[partner]?.total ?? 0);
	if (status === "none") return { badge: null, when: "", difference: null, paper: "" };
	if (paid === null) {
		const late = due < TODAY;
		return {
			badge: late
				? `Vencido há ${daysLate} ${daysLate === 1 ? "dia" : "dias"}`
				: "A pagar",
			when: `${late ? "Venceu" : "Vence"} em ${brDate(due)}`,
			difference: null,
			paper: `Repasse ainda não pago. Vencimento: ${brDate(due)}.`,
			overviewPaper: `${late ? `Vencido há ${daysLate} ${daysLate === 1 ? "dia" : "dias"}, ainda` : "Repasse ainda"} não pago. Vencimento: ${brDate(due)}.`,
		};
	}
	const now = `o total do mês, que agora é ${total}.`;
	const difference =
		missing > 0
			? `Faltam ${brl(missing)} para ${now}`
			: excess > 0
				? `São ${brl(excess)} a mais que ${now}`
				: null;
	const when = `Pago em ${brDate(paid.on)}: ${brl(paid.amount)}`;
	return {
		badge: missing > 0 ? "Pago a menos" : excess > 0 ? "Pago a mais" : "Pago",
		when,
		difference,
		paper: [`Repasse p${when.slice(1)}.`, difference].filter(Boolean).join(" "),
	};
}

export interface ExpectedOverviewRow {
	key: TransferKey;
	name: string;
	active: boolean;
	commission: number;
	material: number;
	total: number;
}

/** The overview's rows of a month: active partners, inactive ones with movement, "Sem parceiro". */
export function expectedOverviewRows(month: string): ExpectedOverviewRow[] {
	const summary = monthSummary(month);
	return transferKeysOf([summary]).map((key) => {
		const line = summary.transfers[key] ?? { commission: 0, material: 0, total: 0 };
		const partner = PARTNERS.find((each) => each.key === key);
		return {
			key,
			name: partner?.name ?? "Sem parceiro",
			active: partner?.active ?? true,
			...line,
		};
	});
}

/**
 * A pattern for texts that sit side by side on the screen: each part must
 * appear in order, with any spacing (also the non-breaking space of "R$ 1,00")
 * between and inside them.
 *
 * Example: `inOrder("Parceira A", "R$ 10,00")`.
 */
export function inOrder(...parts: string[]): RegExp {
	const loose = parts.map((part) => escapeRegExp(part).replace(/\s+/g, "\\s+"));
	return new RegExp(`^\\s*${loose.join("\\s*")}\\s*$`);
}

/** The lines of the screen's main area (the navigation has lists of its own). */
export function mainItems(page: Page): Locator {
	return page.getByRole("main").getByRole("listitem");
}

/** Opens the overview of a month and waits for its totals. */
export async function openOverview(page: Page, month: string): Promise<void> {
	await page.goto(`${REPORT_PATH}?month=${month}`);
	await expect(
		page.getByRole("heading", { name: "Relatório do parceiro" }),
	).toBeVisible();
	await expect(page.getByText(monthName(month), { exact: true })).toBeVisible();
}

/** The heading of the statement on screen: the partner's name. */
export function statementHeading(page: Page, partner: PartnerKey): Locator {
	return page.getByRole("heading", { level: 2, name: partnerName(partner) });
}

/**
 * Opens a partner's statement the way a person does: the month's overview,
 * then the partner in the select (ids never come from the specs).
 *
 * Example: `await openStatement(page, "A", "2027-03")`.
 */
export async function openStatement(
	page: Page,
	partner: PartnerKey,
	month: string,
): Promise<void> {
	await openOverview(page, month);
	const option = new RegExp(`^${escapeRegExp(partnerName(partner))}( \\(inativo\\))?$`);
	const select = page.getByLabel("Parceiro", { exact: true });
	const value = await select
		.locator("option")
		.filter({ hasText: option })
		.getAttribute("value");
	await select.selectOption(value);
	await expect(statementHeading(page, partner)).toBeVisible();
}
