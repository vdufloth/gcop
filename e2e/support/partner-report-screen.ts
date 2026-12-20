import type { Locator, Page } from "@playwright/test";
import { expect } from "@playwright/test";
import {
	monthSummary,
	partnerReport,
	type TransferKey,
	transferKeysOf,
} from "../model/calculator.ts";
import {
	CLINIC,
	ENTRIES,
	type ModelEntry,
	PARTNERS,
	PATIENTS,
	PAYER,
	type PartnerKey,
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

function entryOf(key: string): ModelEntry {
	const entry = ENTRIES.find((each) => each.key === key);
	if (!entry) throw new Error(`Unknown entry "${key}"; expected a key of ENTRIES.`);
	return entry;
}

/** Who a line is about: the patient (or her initials), or the contract's payer. */
function billedTo(entry: ModelEntry, initials: boolean): string {
	if (entry.kind === "contract") return PAYER;
	const patient = PATIENTS.find((each) => each.key === entry.patient);
	if (!patient) throw new Error(`Entry "${entry.key}" has no patient in PATIENTS.`);
	return initials ? initialsOf(patient.name) : patient.name;
}

function originOf(entry: ModelEntry): string {
	const noun = entry.kind === "contract" ? "Contrato" : "Atendimento";
	return `${noun} de ${brDate(entry.date)}`;
}

export interface ExpectedCommissionLine {
	receivedOn: string;
	billedTo: string;
	/** Procedure or contract description; "—" in the table when there is none. */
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

function describe(entry: ModelEntry, initials: boolean) {
	return {
		billedTo: billedTo(entry, initials),
		what: entry.procedure ?? entry.description ?? null,
		launchedOn: brDate(entry.date),
		origin: originOf(entry),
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
			...describe(entryOf(line.entry), initials),
			receivedOn: brDate(line.receivedOn),
			received: brl(line.amount),
			rate: percent(line.commissionBps),
			commission: brl(line.commission),
		})),
		materials: report.materials.map((line) => ({
			...describe(entryOf(line.entry), initials),
			material: brl(line.amount),
		})),
		receivedTotal: brl(received),
		commissionTotal: brl(report.commissionTotal),
		materialTotal: brl(report.materialTotal),
		total: brl(report.total),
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
