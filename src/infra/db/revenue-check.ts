import type { ClinicContext } from "../../core/use-cases/context.ts";
import { getYearlySummary } from "../../core/use-cases/summaries.ts";
import type { Db } from "./client.ts";
import { createRepositories } from "./repositories/index.ts";

/*
 * Compares what the months said before migrations 0008 and 0009 (contracts
 * become other revenue, receipts with invoice get one of their own) with what
 * the app calculates after them. The "before" side is plain SQL on the old
 * tables with the old rules, written apart from the app. No name and no amount
 * leaves this file: only which months, and which figures, differ.
 */

/** One month as both sides give it. Money in cents. */
interface MonthFigures {
	/** Received with an invoice before; the invoices after. */
	invoiced: number;
	received: number;
	tax: number;
	commission: number;
	material: number;
	profit: number;
	/** Partner id ("" for none) → commission plus material; zeros left out. */
	transfers: Record<string, number>;
}

export interface OldRevenue {
	/** "slug" → "YYYY-MM" → figures. */
	months: Map<string, Map<string, MonthFigures>>;
	/** "slug" → everything still owed: positive balances of entries and contracts. */
	openCents: Map<string, number>;
}

interface OldReceipt {
	slug: string;
	date: string;
	amount: number;
	invoice: number;
	taxBps: number;
	commissionBps: number;
	partner: string | null;
}

interface OldEntry {
	slug: string;
	date: string;
	material: number;
	partner: string | null;
	open: number;
}

const share = (cents: number, bps: number) => Math.floor((cents * bps + 5000) / 10_000);

function emptyMonth(): MonthFigures {
	return {
		invoiced: 0,
		received: 0,
		tax: 0,
		commission: 0,
		material: 0,
		profit: 0,
		transfers: {},
	};
}

function monthIn(revenue: OldRevenue, slug: string, date: string): MonthFigures {
	const months = revenue.months.get(slug) ?? new Map<string, MonthFigures>();
	revenue.months.set(slug, months);
	const month = date.slice(0, 7);
	const figures = months.get(month) ?? emptyMonth();
	months.set(month, figures);
	return figures;
}

function addTransfer(figures: MonthFigures, partner: string | null, cents: number) {
	if (cents === 0) return;
	const key = partner ?? "";
	figures.transfers[key] = (figures.transfers[key] ?? 0) + cents;
}

/**
 * Every month as the tables of migration 0007 give it.
 *
 * Example: `const before = readOldRevenue(db)`, then `runMigrations(db)`.
 */
export function readOldRevenue(db: Db): OldRevenue {
	const revenue: OldRevenue = { months: new Map(), openCents: new Map() };
	const receipts = db.$client
		.prepare(
			`select c.slug, r.date, r.amount_cents as amount, r.has_invoice as invoice,
				r.tax_rate_bps as taxBps, r.commission_rate_bps as commissionBps,
				r.partner_id as partner
			from receipts r join clinics c on c.id = r.clinic_id`,
		)
		.all() as OldReceipt[];
	for (const receipt of receipts) {
		const figures = monthIn(revenue, receipt.slug, receipt.date);
		const tax = receipt.invoice ? share(receipt.amount, receipt.taxBps) : 0;
		const commission = share(receipt.amount, receipt.commissionBps);
		figures.invoiced += receipt.invoice ? receipt.amount : 0;
		figures.received += receipt.amount;
		figures.tax += tax;
		figures.commission += commission;
		figures.profit += receipt.amount - tax - commission;
		addTransfer(figures, receipt.partner, commission);
	}
	const entries = db.$client
		.prepare(
			`select c.slug, e.date, e.material_cents as material, e.partner_id as partner,
				max(0, e.amount_cents - coalesce((select sum(r.amount_cents) from receipts r
					where r.entry_id = e.id and r.clinic_id = e.clinic_id), 0)) as open
			from entries e join clinics c on c.id = e.clinic_id`,
		)
		.all() as OldEntry[];
	for (const entry of entries) {
		const figures = monthIn(revenue, entry.slug, entry.date);
		figures.material += entry.material;
		figures.profit -= entry.material;
		addTransfer(figures, entry.partner, entry.material);
		const open = revenue.openCents.get(entry.slug) ?? 0;
		revenue.openCents.set(entry.slug, open + entry.open);
	}
	return revenue;
}

export interface RevenueCheck {
	slug: string;
	/** A month, or "a receber" for everything still owed. */
	what: string;
	/** The figures that differ; empty when all are equal. */
	different: string[];
}

const LABELS: [keyof MonthFigures, string][] = [
	["invoiced", "notas"],
	["received", "recebido"],
	["tax", "imposto"],
	["commission", "comissões"],
	["material", "material"],
	["profit", "lucro"],
];

function differences(before: MonthFigures, after: MonthFigures): string[] {
	const different = LABELS.filter(([key]) => before[key] !== after[key]).map(
		([, label]) => label,
	);
	const partners = new Set([
		...Object.keys(before.transfers),
		...Object.keys(after.transfers),
	]);
	const moved = [...partners].some(
		(key) => (before.transfers[key] ?? 0) !== (after.transfers[key] ?? 0),
	);
	return moved ? [...different, "repasses"] : different;
}

/** The months of the years in question, as the app calculates them. */
async function appMonths(
	db: Db,
	context: ClinicContext,
	years: Set<number>,
): Promise<Map<string, MonthFigures>> {
	const repos = createRepositories(db);
	const months = new Map<string, MonthFigures>();
	for (const year of years) {
		for (const summary of await getYearlySummary(repos, context, { year })) {
			const figures: MonthFigures = {
				invoiced: summary.invoicedCents,
				received: summary.receivedCents,
				tax: summary.taxCents,
				commission: summary.commissionCents,
				material: summary.materialCents,
				profit: summary.profitBeforeExpensesCents,
				transfers: {},
			};
			for (const line of summary.partners) {
				addTransfer(figures, line.partnerId, line.transferCents);
			}
			months.set(summary.month, figures);
		}
	}
	return months;
}

/** What appointments still owe plus other revenue still expected. */
async function owedCents(db: Db, context: ClinicContext): Promise<number> {
	const repos = createRepositories(db);
	const clinicId = context.clinic.id;
	const appointments = await repos.appointments.list(clinicId, { order: "newest" });
	const expected = await repos.otherRevenues.listExpected(clinicId);
	return (
		appointments.reduce(
			(total, { amountCents, receivedCents }) =>
				total + Math.max(0, amountCents - receivedCents),
			0,
		) + expected.reduce((total, revenue) => total + revenue.amountCents, 0)
	);
}

/**
 * Compares a clinic's months before and after, on the migrated database.
 *
 * Example: `await compareRevenue(db, context, before)` →
 * `[{ slug: "exemplo", what: "2027-03", different: [] }, …]`.
 */
export async function compareRevenue(
	db: Db,
	context: ClinicContext,
	before: OldRevenue,
): Promise<RevenueCheck[]> {
	const { slug } = context.clinic;
	const old = before.months.get(slug) ?? new Map<string, MonthFigures>();
	const years = new Set([...old.keys()].map((month) => Number(month.slice(0, 4))));
	const now = await appMonths(db, context, years);
	const checks = [...now.keys()].sort().map((month) => ({
		slug,
		what: month,
		different: differences(
			old.get(month) ?? emptyMonth(),
			now.get(month) ?? emptyMonth(),
		),
	}));
	const owed = await owedCents(db, context);
	const same = owed === (before.openCents.get(slug) ?? 0);
	return [...checks, { slug, what: "a receber", different: same ? [] : ["saldo"] }];
}
