import { firstDayOf, lastDayOf, type YearMonth } from "../domain/dates.ts";
import {
	type Forecast,
	forecast,
	type Settlement,
	settlement,
} from "../domain/entry.ts";
import type { Cents } from "../domain/money.ts";
import { searchKey } from "../domain/text.ts";
import { type EntryTotals, entryTotals } from "../domain/totals.ts";
import type { EntryListItem, Repositories } from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import {
	entryIdInput,
	listEntriesInput,
	listEntriesOfInput,
	listOpenEntriesInput,
	listPayerEntriesInput,
} from "./entry-inputs.ts";
import { type FollowUpView, followUpViewer } from "./follow-ups.ts";
import { type ReceiptView, receiptView } from "./receipts.ts";
import { currentMonth } from "./shared.ts";

/* Reading entries. Writing them is in `entry-commands.ts`. */

type ReadRepos = Pick<Repositories, "entries" | "receipts" | "followUps">;

export const ENTRY_NOT_FOUND = "Lançamento não encontrado.";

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
 * newest first, optionally filtered by settlement status, kind and partner. A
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
	const { status, kind, ...input } = listEntriesInput.parse(rawInput);
	const month = input.month ?? currentMonth(context);
	const clinicId = context.clinic.id;
	const partnerId = await knownPartnerId(repos, clinicId, input.partnerId);
	const found = await repos.entries.list(clinicId, {
		from: firstDayOf(month),
		to: lastDayOf(month),
		kind,
		partnerId,
		order: "newest",
	});
	const entries = found
		.map(entryView)
		.filter((entry) => status === undefined || entry.settlement.status === status);
	return { month, partnerId: partnerId ?? null, entries, totals: entryTotals(entries) };
}

/**
 * Every entry of one patient or of one payer, newest first.
 *
 * Example: `listEntriesOf(repos, context, { patientId })`.
 */
export async function listEntriesOf(
	repos: Pick<Repositories, "entries">,
	context: ClinicContext,
	rawInput: unknown,
): Promise<EntryView[]> {
	const owner = listEntriesOfInput.parse(rawInput);
	const found = await repos.entries.list(context.clinic.id, {
		...owner,
		order: "newest",
	});
	return found.map(entryView);
}

export interface PayerEntries {
	payerId: string;
	/** The newest ones, at most `perPayer`. */
	entries: EntryView[];
	hasMore: boolean;
}

/**
 * The latest entries of each payer of the clinic (the Contratos screen); the
 * rest of a payer's entries come from `listEntriesOf`.
 *
 * Example: `listPayerEntries(repos, context, { perPayer: 5 })`.
 */
export async function listPayerEntries(
	repos: Pick<Repositories, "entries" | "payers">,
	context: ClinicContext,
	rawInput?: unknown,
): Promise<PayerEntries[]> {
	const { perPayer } = listPayerEntriesInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const payers = await repos.payers.list(clinicId);
	return Promise.all(
		payers.map(async (payer): Promise<PayerEntries> => {
			const found = await repos.entries.list(clinicId, {
				payerId: payer.id,
				order: "newest",
				limit: perPayer + 1,
			});
			return {
				payerId: payer.id,
				entries: found.slice(0, perPayer).map(entryView),
				hasMore: found.length > perPayer,
			};
		}),
	);
}

/**
 * Entries of any month that still have a balance to receive (open and
 * partial; paid and overpaid ones are out), oldest first, optionally narrowed
 * by the patient's or payer's name (case and accents are ignored). The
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

/** One entry with its forecast, settlement, receipts and follow-ups, in three reads. */
export async function getEntry(
	repos: ReadRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<EntryDetail> {
	const { id } = entryIdInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const entry = await repos.entries.findListItem(clinicId, id);
	if (!entry) throw new DomainError("not_found", ENTRY_NOT_FOUND);
	const [receipts, followUps] = await Promise.all([
		repos.receipts.list(clinicId, { entryId: id }),
		repos.followUps.list(clinicId, { entryId: id, order: "created" }),
	]);
	return {
		entry: entryView(entry),
		forecast: forecast(entry),
		receipts: receipts.map(receiptView),
		followUps: followUps.map(followUpViewer(context)),
	};
}
