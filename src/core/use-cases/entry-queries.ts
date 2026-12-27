import { firstDayOf, lastDayOf, type YearMonth } from "../domain/dates.ts";
import {
	type Forecast,
	forecast,
	type Settlement,
	settlement,
} from "../domain/entry.ts";
import { invoiceTotals, missingInvoiceCents } from "../domain/invoice.ts";
import type { Cents } from "../domain/money.ts";
import { searchKey } from "../domain/text.ts";
import { type EntryTotals, entryTotals } from "../domain/totals.ts";
import type { EntryListItem, InvoiceListItem, Repositories } from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import {
	entryIdInput,
	listEntriesInput,
	listEntriesOfInput,
	listOpenEntriesInput,
} from "./entry-inputs.ts";
import { type FollowUpView, followUpViewer } from "./follow-ups.ts";
import { type ReceiptView, receiptView } from "./receipts.ts";
import { currentMonth } from "./shared.ts";

/* Reading entries. Writing them is in `entry-commands.ts`. */

type ReadRepos = Pick<Repositories, "entries" | "receipts" | "invoices" | "followUps">;

export const ENTRY_NOT_FOUND = "Atendimento não encontrado.";

/** An entry with the names it points to and its settlement. */
export interface EntryView extends EntryListItem {
	settlement: Settlement;
}

export type { EntryTotals } from "../domain/totals.ts";

export interface EntryMonth {
	month: YearMonth;
	/** The partner filter that was applied; null when none (or an unknown id). */
	partnerId: string | null;
	/** Newest first, after the filters. */
	entries: EntryView[];
	/** Totals of the listed entries (the whole month when there is no filter). */
	totals: EntryTotals;
}

export interface EntryDetail {
	entry: EntryView;
	forecast: Forecast;
	/** Oldest first. */
	receipts: ReceiptView[];
	/** Oldest first. */
	invoices: InvoiceListItem[];
	/** Marked as having an invoice and not invoiced yet; 0 when nothing is missing. */
	missingInvoiceCents: Cents;
	/** Follow-ups that came from the entry, newest first; with receipts, they block deleting it. */
	followUps: FollowUpView[];
}

export interface OpenEntries {
	/** Oldest first, at most the limit asked. */
	entries: EntryView[];
	hasMore: boolean;
	/** Every entry with a balance that matches the search, listed or not. */
	total: { count: number; openCents: Cents };
}

export function entryView(entry: EntryListItem): EntryView {
	return { ...entry, settlement: settlement(entry.amountCents, entry.receivedCents) };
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
 * Entries of a month (by entry date; default: the clinic's current month),
 * newest first, optionally filtered by settlement status and partner. A
 * partner id the clinic does not have is ignored, and the answer says so
 * (`partnerId: null`), so the screen shows the filter that was really applied.
 *
 * Example: `listEntries(repos, context, { month: "2027-03", status: "open" })`.
 */
export async function listEntries(
	repos: Pick<Repositories, "entries" | "partners">,
	context: ClinicContext,
	rawInput?: unknown,
): Promise<EntryMonth> {
	const { status, ...input } = listEntriesInput.parse(rawInput);
	const month = input.month ?? currentMonth(context);
	const clinicId = context.clinic.id;
	const partnerId = await knownPartnerId(repos, clinicId, input.partnerId);
	const found = await repos.entries.list(clinicId, {
		from: firstDayOf(month),
		to: lastDayOf(month),
		partnerId,
		order: "newest",
	});
	const entries = found
		.map(entryView)
		.filter((entry) => status === undefined || entry.settlement.status === status);
	return { month, partnerId: partnerId ?? null, entries, totals: entryTotals(entries) };
}

/**
 * Every entry of one patient, newest first.
 *
 * Example: `listEntriesOf(repos, context, { patientId })`.
 */
export async function listEntriesOf(
	repos: Pick<Repositories, "entries">,
	context: ClinicContext,
	rawInput: unknown,
): Promise<EntryView[]> {
	const { patientId } = listEntriesOfInput.parse(rawInput);
	const found = await repos.entries.list(context.clinic.id, {
		patientId,
		order: "newest",
	});
	return found.map(entryView);
}

/**
 * Entries of any month that still have a balance to receive (open and
 * partial; paid and overpaid ones are out), oldest first, optionally narrowed
 * by the patient's name (case and accents are ignored). The
 * database filters and cuts the list; `hasMore` tells it was cut at `limit`,
 * and `total` covers every match.
 *
 * Example: `listOpenEntries(repos, context, { query: "paciente", limit: 10 })`.
 */
export async function listOpenEntries(
	repos: Pick<Repositories, "entries">,
	context: ClinicContext,
	rawInput?: unknown,
): Promise<OpenEntries> {
	const { query, limit } = listOpenEntriesInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const nameTerm = searchKey(query);
	const [found, total] = await Promise.all([
		repos.entries.list(clinicId, {
			withBalance: true,
			nameTerm,
			order: "oldest",
			limit: limit + 1,
		}),
		repos.entries.openBalance(clinicId, nameTerm),
	]);
	return {
		entries: found.slice(0, limit).map(entryView),
		hasMore: found.length > limit,
		total,
	};
}

/** One entry with its forecast, settlement, receipts, invoices and follow-ups, in four reads. */
export async function getEntry(
	repos: ReadRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<EntryDetail> {
	const { id } = entryIdInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const entry = await repos.entries.findListItem(clinicId, id);
	if (!entry) throw new DomainError("not_found", ENTRY_NOT_FOUND);
	const [receipts, invoices, followUps] = await Promise.all([
		repos.receipts.list(clinicId, { entryId: id }),
		repos.invoices.list(clinicId, { of: "entry", entryId: id }),
		repos.followUps.list(clinicId, { entryId: id, order: "created" }),
	]);
	return {
		entry: entryView(entry),
		forecast: forecast(entry),
		receipts: receipts.map(receiptView),
		invoices,
		missingInvoiceCents: missingInvoiceCents(
			entry,
			invoiceTotals(invoices).invoicedCents,
		),
		followUps: followUps.map(followUpViewer(context)),
	};
}
