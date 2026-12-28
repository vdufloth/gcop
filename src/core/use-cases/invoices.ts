import { z } from "zod";
import {
	firstDayOf,
	type IsoDate,
	lastDayOf,
	type YearMonth,
} from "../domain/dates.ts";
import { newId } from "../domain/id.ts";
import {
	type InvoiceTotals,
	invoiceTotals,
	missingInvoiceCents,
} from "../domain/invoice.ts";
import type { Cents } from "../domain/money.ts";
import { TEXT_LIMITS } from "../domain/text.ts";
import type {
	InvoiceListItem,
	InvoiceSource,
	PendingInvoice,
	Repositories,
} from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import {
	assertRecordDate,
	assertSameVersion,
	assertSaved,
	clientId,
	currentMonth,
	isoDate,
	moneyCents,
	optionalMonth,
	optionalText,
	rateBps,
	recordId,
	recordVersion,
} from "./shared.ts";

type WriteRepos = Pick<Repositories, "transaction">;
type SourceRepos = Pick<Repositories, "appointments" | "otherRevenues">;

const NOT_FOUND = "Nota fiscal não encontrada.";

const invoiceFields = {
	issueDate: isoDate,
	amountCents: moneyCents("Informe o valor da nota.").positive(
		"O valor da nota deve ser maior que zero.",
	),
	number: optionalText("O número deve", TEXT_LIMITS.invoiceNumber),
	/** Absent: the clinic's rate on a new invoice, the same one on an edit. */
	taxRateBps: rateBps.optional(),
};

const invoiceSource = z.discriminatedUnion("of", [
	z.object({ of: z.literal("appointment"), appointmentId: recordId }),
	z.object({ of: z.literal("other"), revenueId: recordId }),
]);

/**
 * The invoice saved together with what it is for ("Emitida hoje · valor
 * total"): the same fields, without a source. Absent: nothing was issued yet.
 */
export const issuedNow = z
	.object({ id: clientId, ...invoiceFields })
	.nullish()
	.transform((value) => value ?? null);

export type IssuedNow = NonNullable<z.output<typeof issuedNow>>;

export const createInvoiceInput = z.object({
	id: clientId,
	source: invoiceSource,
	...invoiceFields,
	/**
	 * What the caller saw as still to be invoiced. Sent by the one tap "Emitida
	 * hoje", which shows no form: another tap or device that got there first
	 * is then refused instead of doubling the invoice.
	 */
	seenMissingCents: moneyCents("Valor inválido.").optional(),
});
export const updateInvoiceInput = z.object({
	id: recordId,
	version: recordVersion,
	...invoiceFields,
});
export const deleteInvoiceInput = z.object({
	id: recordId,
	/**
	 * The version the caller means to delete. Sent by "Desfazer", which would
	 * otherwise delete an invoice edited since.
	 */
	version: recordVersion.optional(),
});
export const listInvoicesInput = z.object({ month: optionalMonth }).default({});
export const listInvoicesOfInput = invoiceSource;

export type CreateInvoiceInput = z.input<typeof createInvoiceInput>;
export type UpdateInvoiceInput = z.input<typeof updateInvoiceInput>;
export type DeleteInvoiceInput = z.input<typeof deleteInvoiceInput>;
export type ListInvoicesInput = z.input<typeof listInvoicesInput>;
export type ListInvoicesOfInput = z.input<typeof listInvoicesOfInput>;

/** An invoice is a document that exists: it is never dated ahead. */
function assertIssueDate(date: IsoDate, context: ClinicContext): void {
	assertRecordDate(date, context, "issueDate");
	if (date <= context.today) return;
	throw new DomainError(
		"invalid",
		"A data da nota não pode ser depois de hoje.",
		"issueDate",
	);
}

/**
 * Registers the invoice typed in the form of an appointment or of other
 * revenue, inside the transaction that saves it.
 */
export async function issueWith(
	tx: Pick<Repositories, "invoices">,
	context: ClinicContext,
	saved: { source: InvoiceSource; hasInvoice: boolean },
	issued: IssuedNow | null,
): Promise<void> {
	if (issued === null) return;
	if (!saved.hasInvoice) {
		throw new DomainError("invalid", "Marque “Com nota fiscal” para registrar a nota.");
	}
	assertIssueDate(issued.issueDate, context);
	const { id, taxRateBps = context.clinic.taxRateBps, ...fields } = issued;
	await tx.invoices.insert(context.clinic.id, {
		id: id ?? newId(),
		source: saved.source,
		taxRateBps,
		...fields,
	});
}

/** Refuses to say "sem nota" of something whose invoices exist. */
export async function assertInvoiceMarkStays(
	tx: Pick<Repositories, "invoices">,
	clinicId: string,
	source: InvoiceSource,
	change: { from: boolean; to: boolean },
): Promise<void> {
	if (!change.from || change.to) return;
	if ((await tx.invoices.totalOf(clinicId, source)).count === 0) return;
	throw new DomainError(
		"invalid",
		"Já existe nota fiscal registrada. Exclua a nota antes de desmarcar.",
	);
}

/** Refuses to delete something whose invoices exist; `what` names it. */
export async function assertNoInvoices(
	tx: Pick<Repositories, "invoices">,
	clinicId: string,
	source: InvoiceSource,
	what: string,
): Promise<void> {
	if ((await tx.invoices.totalOf(clinicId, source)).count === 0) return;
	throw new DomainError(
		"invalid",
		`Este ${what} tem nota fiscal. Exclua a nota antes de excluir o ${what}.`,
	);
}

async function assertInvoiceable(
	tx: SourceRepos,
	clinicId: string,
	source: InvoiceSource,
): Promise<{ hasInvoice: boolean; amountCents: Cents }> {
	const found =
		source.of === "appointment"
			? await tx.appointments.findById(clinicId, source.appointmentId)
			: await tx.otherRevenues.findById(clinicId, source.revenueId);
	if (!found) {
		throw new DomainError(
			"not_found",
			source.of === "appointment"
				? "Atendimento não encontrado."
				: "Recebimento não encontrado.",
		);
	}
	if (found.hasInvoice) return found;
	throw new DomainError(
		"invalid",
		"Está marcado como sem nota fiscal. Edite e marque “Com nota fiscal” antes.",
	);
}

async function assertStillMissing(
	tx: Pick<Repositories, "invoices">,
	clinicId: string,
	source: InvoiceSource,
	amounts: { hasInvoice: boolean; amountCents: Cents; seenMissingCents: Cents },
): Promise<void> {
	const invoiced = await tx.invoices.totalOf(clinicId, source);
	const missing = missingInvoiceCents(amounts, invoiced.amountCents);
	if (missing === amounts.seenMissingCents) return;
	throw new DomainError(
		"conflict",
		"O que falta emitir mudou: a nota pode já ter sido registrada. Confira a lista.",
	);
}

/**
 * Registers an invoice the clinic issued, freezing its tax rate: the one typed
 * (the invoice of a month with another rate), or the clinic's current one.
 * There may be several for the same appointment (installments), and their sum
 * may differ from its value: the screen says so, nothing is refused.
 *
 * Idempotent on `id`, like `registerReceipt`.
 *
 * Example: `createInvoice(repos, context, { source: { of: "appointment", appointmentId },
 * issueDate: "2027-03-15", amountCents: 40_000 })` → `{ id }`.
 */
export async function createInvoice(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<{ id: string }> {
	const {
		id: sentId,
		source,
		seenMissingCents,
		taxRateBps = context.clinic.taxRateBps,
		...fields
	} = createInvoiceInput.parse(rawInput);
	assertIssueDate(fields.issueDate, context);
	const clinicId = context.clinic.id;
	const id = sentId ?? newId();
	await repos.transaction(async (tx) => {
		if (sentId && (await tx.invoices.findById(clinicId, sentId))) return;
		const found = await assertInvoiceable(tx, clinicId, source);
		if (seenMissingCents !== undefined) {
			await assertStillMissing(tx, clinicId, source, { ...found, seenMissingCents });
		}
		await tx.invoices.insert(clinicId, { id, source, taxRateBps, ...fields });
	});
	return { id };
}

/** Changes the date, the amount, the number or the tax rate (which stays when not sent). */
export async function updateInvoice(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id, version, ...typed } = updateInvoiceInput.parse(rawInput);
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		const previous = await tx.invoices.findById(clinicId, id);
		if (!previous) throw new DomainError("not_found", NOT_FOUND);
		assertSameVersion(previous.version, version);
		// A date that stays is not judged again: old records may be dated ahead.
		const changes = { ...typed, taxRateBps: typed.taxRateBps ?? previous.taxRateBps };
		if (changes.issueDate !== previous.issueDate) {
			assertIssueDate(changes.issueDate, context);
		}
		assertSaved(await tx.invoices.update(clinicId, id, changes, version));
	});
}

export async function deleteInvoice(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id, version } = deleteInvoiceInput.parse(rawInput);
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		const found = await tx.invoices.findById(clinicId, id);
		if (!found) throw new DomainError("not_found", NOT_FOUND);
		if (version !== undefined) assertSameVersion(found.version, version);
		await tx.invoices.delete(clinicId, id);
	});
}

export interface InvoiceMonth {
	month: YearMonth;
	/** Newest first. */
	invoices: InvoiceListItem[];
	totals: InvoiceTotals;
}

/** The invoices issued in a month (default: the clinic's current one). */
export async function listInvoices(
	repos: Pick<Repositories, "invoices">,
	context: ClinicContext,
	rawInput?: unknown,
): Promise<InvoiceMonth> {
	const month = listInvoicesInput.parse(rawInput).month ?? currentMonth(context);
	const found = await repos.invoices.list(context.clinic.id, {
		from: firstDayOf(month),
		to: lastDayOf(month),
	});
	return { month, invoices: found.reverse(), totals: invoiceTotals(found) };
}

/** The invoices of one appointment or other revenue, oldest first. */
export async function listInvoicesOf(
	repos: Pick<Repositories, "invoices">,
	context: ClinicContext,
	rawInput: unknown,
): Promise<InvoiceListItem[]> {
	return repos.invoices.list(context.clinic.id, listInvoicesOfInput.parse(rawInput));
}

export interface PendingInvoiceView extends PendingInvoice {
	missingCents: Cents;
}

export interface PendingInvoices {
	/** The oldest first. */
	items: PendingInvoiceView[];
	/** How much they miss together. */
	missingCents: Cents;
}

/**
 * "Notas a emitir": what is marked as having an invoice and whose invoices do
 * not add up to its value yet, of any month.
 *
 * Example: `listPendingInvoices(repos, context)` → `{ items: [{ who, missingCents:
 * 30_000, ... }], missingCents: 30_000 }`.
 */
export async function listPendingInvoices(
	repos: Pick<Repositories, "invoices">,
	context: ClinicContext,
): Promise<PendingInvoices> {
	const found = await repos.invoices.listPending(context.clinic.id, context.today);
	const items = found.map((item) => ({
		...item,
		missingCents: missingInvoiceCents(
			{ hasInvoice: true, amountCents: item.amountCents },
			item.invoicedCents,
		),
	}));
	return {
		items,
		missingCents: items.reduce((total, item) => total + item.missingCents, 0),
	};
}

/**
 * How many "Notas a emitir" there are, for the menu: the length of what
 * `listPendingInvoices` lists, read on every navigation, so without the list.
 *
 * Example: `await countPendingInvoices(repos, context)` → `3`.
 */
export async function countPendingInvoices(
	repos: Pick<Repositories, "invoices">,
	context: ClinicContext,
): Promise<number> {
	return repos.invoices.countPending(context.clinic.id, context.today);
}
