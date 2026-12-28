/**
 * What the appointment form keeps while it is filled and how it becomes the input of
 * the use cases. No React here: the form component only wires these.
 */
import {
	type InvoiceDraft,
	ISSUED_FIELD_IDS,
	invoiceDraftConcerns,
	newInvoiceDraft,
	readInvoiceDraft,
} from "../../../components/invoice-form.ts";
import type { SelectOption } from "../../../components/option-select.tsx";
import type { PickedPatient } from "../../../components/patient-picker.tsx";
import {
	commissionRateToFreeze,
	type Forecast,
	forecast,
} from "../../../core/domain/appointment.ts";
import {
	appointmentConcerns,
	type Concern,
} from "../../../core/domain/confirmation.ts";
import type { IsoDate } from "../../../core/domain/dates.ts";
import {
	type BasisPoints,
	type Cents,
	parsePercent,
	readMoney,
} from "../../../core/domain/money.ts";
import type {
	AppointmentView,
	CreateAppointmentInput,
} from "../../../core/use-cases/appointments.ts";
import type { AppointmentChoices } from "../../../lib/device-choices.ts";
import type { FieldErrors } from "../../../lib/field-problems.ts";

export const INVALID_MATERIAL =
	"Material a repassar inválido. Use um número como 50,00.";
export const INVALID_RECEIVED = "Valor recebido inválido. Use um número como 150,00.";
export const INVALID_COMMISSION =
	"Comissão inválida. Use um número de 0 a 100, como 40 ou 37,5.";

export interface Named {
	id: string;
	name: string;
	active: boolean;
}

export interface PartnerOption extends Named {
	commissionRateBps: BasisPoints;
}

export interface ProcedureOption extends Named {
	/** The usual price; null when it has none. */
	defaultAmountCents: Cents | null;
}

export interface AppointmentFormOptions {
	today: IsoDate;
	/** The clinic's tax rate today; a new appointment freezes it. */
	taxRateBps: BasisPoints;
	partners: PartnerOption[];
	procedures: ProcedureOption[];
	paymentMethods: Named[];
}

/** What a new appointment starts with (shortcuts from other screens). */
export interface AppointmentFormStart {
	patient?: PickedPatient;
}

/** What the app itself wrote in the amount field, from a procedure's usual price. */
export interface AmountFill {
	/** What the field started with the last time it was written. */
	cents: Cents | null;
	/** Grows each time, to start the field over. */
	times: number;
	/** The amount there is the usual price, and nobody touched it. */
	isPrice: boolean;
}

/** The fields the preview and the warnings depend on; the others are read on submit. */
export interface AppointmentDraft {
	date: IsoDate;
	patient: PickedPatient | null;
	partnerId: string;
	amountCents: Cents | null;
	amountFill: AmountFill;
	materialCents: Cents | null;
	/** Fields with a text that is not an amount (their cents are null, as when empty). */
	unreadable: { amount: boolean; material: boolean };
	hasInvoice: boolean;
	/** The invoice to register together, while `hasInvoice` is on and it had none before. */
	invoice: InvoiceDraft;
	/** What was typed in the commission field; null while untouched. */
	commissionText: string | null;
	/** "Recebido agora": register a receipt together with the new appointment. */
	receivedNow: boolean;
	/**
	 * What was typed as received; undefined while untouched (it then follows the
	 * appointment's amount), null when it is not an amount.
	 */
	receivedCents: Cents | null | undefined;
	paymentMethodId: string;
}

export type ReadResult<T> = { value: T } | { error: string };

/** Where each thing the server may refuse is typed, by its path in the input. */
export const APPOINTMENT_FIELD_IDS = {
	date: "appointment-date",
	patientId: "appointment-patient",
	procedureId: "appointment-procedure",
	partnerId: "appointment-partner",
	amountCents: "appointment-amount",
	materialCents: "appointment-material",
	commissionRateBps: "appointment-commission",
	notes: "appointment-notes",
	"receivedNow.amountCents": "appointment-received-amount",
	"receivedNow.paymentMethodId": "appointment-received-method",
	...ISSUED_FIELD_IDS,
};

export const INVALID_APPOINTMENT_AMOUNT = "Valor inválido. Use um número como 250,00.";

/** The fields of an appointment as the use cases take them, without what identifies it. */
export type AppointmentInputFields = Omit<CreateAppointmentInput, "id">;

/** Active records, plus the one the appointment already points to. */
export function pickable(
	items: Named[],
	currentId: string | null | undefined,
): SelectOption[] {
	return items
		.filter((item) => item.active || item.id === currentId)
		.map((item) => ({ value: item.id, label: item.name }));
}

export function initialDraft(
	appointment: AppointmentView | undefined,
	start: AppointmentFormStart,
	today: IsoDate,
): AppointmentDraft {
	const patient = appointment
		? {
				id: appointment.patientId,
				name: appointment.patientName,
				guardianName: null,
				birthDate: null,
			}
		: null;
	return {
		date: appointment?.date ?? today,
		patient: patient ?? start.patient ?? null,
		partnerId: appointment?.partnerId ?? "",
		amountCents: appointment?.amountCents ?? null,
		amountFill: { cents: appointment?.amountCents ?? null, times: 0, isPrice: false },
		materialCents: appointment?.materialCents ?? null,
		unreadable: { amount: false, material: false },
		hasInvoice: appointment?.hasInvoice ?? false,
		invoice: newInvoiceDraft(today),
		commissionText: null,
		receivedNow: false,
		receivedCents: undefined,
		paymentMethodId: "",
	};
}

/**
 * The last choices made on this device, for a new appointment to start with. A
 * partner or payment method that is no longer offered is left out.
 *
 * Example: `rememberedStart({ partnerId: "p1", hasInvoice: true }, options)` →
 * `{ partnerId: "p1", hasInvoice: true }` while "p1" is an active partner.
 */
export function rememberedStart(
	choices: Partial<AppointmentChoices>,
	options: Pick<AppointmentFormOptions, "today" | "partners" | "paymentMethods">,
): Partial<
	Pick<AppointmentDraft, "partnerId" | "paymentMethodId" | "hasInvoice" | "invoice">
> {
	const offered = (items: Named[], id: string | undefined) =>
		items.some((item) => item.active && item.id === id) ? id : undefined;
	const start = {
		partnerId: offered(options.partners, choices.partnerId),
		paymentMethodId: offered(options.paymentMethods, choices.paymentMethodId),
		hasInvoice: choices.hasInvoice,
		// Ticked by the app, not by hand: "issued today" only if that was the last answer.
		invoice: choices.hasInvoice
			? newInvoiceDraft(options.today, choices.invoiceIssued ?? false)
			: undefined,
	};
	return Object.fromEntries(
		Object.entries(start).filter(([, value]) => value !== undefined),
	);
}

/**
 * What changes in the amount when another procedure is chosen. Its usual price
 * goes into an empty field, never over what someone typed. A price the app wrote
 * and nobody touched belongs to the procedure before: it gives way to the new
 * one's or, when that has none, to an empty field, since saving the price of
 * something else is worse than being asked for the amount.
 *
 * `written` is what the field shows, valid or not.
 *
 * Example: `amountForProcedure(draft, "", cleaning)` → `{ amountCents: 18_000,
 * amountFill: { cents: 18_000, times: 1, isPrice: true } }`.
 */
export function amountForProcedure(
	{ amountFill }: Pick<AppointmentDraft, "amountFill">,
	written: string,
	procedure: Pick<ProcedureOption, "defaultAmountCents"> | null,
): Partial<Pick<AppointmentDraft, "amountCents" | "amountFill">> {
	const isEmpty = written.trim() === "";
	if (!isEmpty && !amountFill.isPrice) return {};
	const cents = procedure?.defaultAmountCents ?? null;
	if (cents === null && isEmpty) return {};
	return {
		amountCents: cents,
		amountFill: { cents, times: amountFill.times + 1, isPrice: cents !== null },
	};
}

/** What changes when someone types in the amount: it is theirs from then on. */
export function typedAmount(
	{ amountFill, unreadable }: Pick<AppointmentDraft, "amountFill" | "unreadable">,
	amountCents: Cents | null,
	isReadable = true,
): Pick<AppointmentDraft, "amountCents" | "amountFill" | "unreadable"> {
	return {
		amountCents,
		amountFill: { ...amountFill, isPrice: false },
		unreadable: { ...unreadable, amount: !isReadable },
	};
}

/**
 * The commission to send for this appointment.
 *
 * - no partner, or the field untouched: null (the server keeps the frozen rate
 *   or takes the partner's current one);
 * - the field emptied: the partner's current rate, as the placeholder says;
 * - anything else: what was typed, or an error when it is not a percentage.
 *
 * Example: `typedCommission({ ...draft, commissionText: "37,5" }, partner)` →
 * `{ value: 3750 }`.
 */
export function typedCommission(
	draft: Pick<AppointmentDraft, "commissionText">,
	partner: PartnerOption | null,
): ReadResult<BasisPoints | null> {
	if (partner === null || draft.commissionText === null) return { value: null };
	const text = draft.commissionText.trim();
	if (text === "") return { value: partner.commissionRateBps };
	const bps = parsePercent(text);
	if (bps === null || bps > 10_000) {
		return { error: INVALID_COMMISSION };
	}
	return { value: bps };
}

/** An optional amount field: empty is zero. */
function optionalMoney(value: FormDataEntryValue | null): ReadResult<Cents> {
	if (typeof value !== "string" || value.trim() === "") return { value: 0 };
	const cents = readMoney(value);
	if (cents === null) return { error: INVALID_MATERIAL };
	return { value: cents };
}

/** What "recebido agora" will register: the amount typed, or the appointment's own. */
export function receivedNowCents(
	draft: Pick<AppointmentDraft, "receivedNow" | "receivedCents" | "amountCents">,
): Cents | null {
	if (!draft.receivedNow) return null;
	return draft.receivedCents === undefined ? draft.amountCents : draft.receivedCents;
}

function receivedNowOf(
	draft: AppointmentDraft,
): ReadResult<AppointmentInputFields["receivedNow"]> {
	if (!draft.receivedNow) return { value: null };
	const amountCents = receivedNowCents(draft);
	if (amountCents === null) {
		return { error: INVALID_RECEIVED };
	}
	return { value: { amountCents, paymentMethodId: draft.paymentMethodId } };
}

/**
 * Whether the form asks for the invoice: "Com nota fiscal" was just ticked. An
 * appointment that already had it, or that has invoices from when it did, keeps them
 * on its own page.
 */
export function asksForInvoice(
	draft: Pick<AppointmentDraft, "hasInvoice">,
	appointment: Pick<AppointmentView, "hasInvoice"> | undefined,
	invoiceCount = 0,
): boolean {
	return draft.hasInvoice && !appointment?.hasInvoice && invoiceCount === 0;
}

/**
 * Turns the form into what the use case takes, or the message of each field
 * that cannot be read, by the control's id. Field rules stay in the use case.
 */
export function readAppointmentInput(
	form: FormData,
	draft: AppointmentDraft,
	partner: PartnerOption | null,
	appointment?: Pick<AppointmentView, "hasInvoice">,
	invoiceCount = 0,
): { value: AppointmentInputFields } | { fields: FieldErrors } {
	const { amountCents } = draft;
	const material = optionalMoney(form.get("material"));
	const commission = typedCommission(draft, partner);
	const received = receivedNowOf(draft);
	const invoice = readInvoiceDraft(
		asksForInvoice(draft, appointment, invoiceCount) ? draft.invoice : null,
		amountCents,
	);
	if (
		amountCents === null ||
		"error" in material ||
		"error" in commission ||
		"error" in received ||
		"fields" in invoice
	) {
		return {
			fields: {
				...problemAt("appointment-material", material),
				...problemAt("appointment-commission", commission),
				...amountProblems(form, draft, received),
				// Following a wrong amount above, the invoice's own is not the problem.
				...("fields" in invoice && amountCents !== null ? invoice.fields : {}),
			},
		};
	}
	const text = (name: string) => String(form.get(name) ?? "");
	return {
		value: {
			date: draft.date,
			patientId: draft.patient?.id ?? "",
			procedureId: text("procedureId"),
			partnerId: draft.partnerId,
			amountCents,
			hasInvoice: draft.hasInvoice,
			invoice: invoice.value,
			materialCents: material.value,
			commissionRateBps: commission.value,
			notes: text("notes"),
			receivedNow: received.value,
		},
	};
}

function problemAt(id: string, read: ReadResult<unknown>): FieldErrors {
	return "error" in read ? { [id]: read.error } : {};
}

/** The amount and what was received of it, which follows the amount until typed. */
function amountProblems(
	form: FormData,
	draft: AppointmentDraft,
	received: ReadResult<unknown>,
): FieldErrors {
	if (draft.amountCents !== null) {
		return problemAt("appointment-received-amount", received);
	}
	const isBlank = String(form.get("amount") ?? "").trim() === "";
	return {
		"appointment-amount": isBlank ? "Informe o valor." : INVALID_APPOINTMENT_AMOUNT,
		...(draft.receivedCents === null
			? problemAt("appointment-received-amount", received)
			: {}),
	};
}

export interface PreviewTerms {
	/** The rate the server will freeze if the commission field is left alone. */
	untouchedRateBps: BasisPoints;
	/** The partner's rate today: what an emptied commission field means. */
	partnerRateBps: BasisPoints | null;
	/** Null while what is typed in the commission field is not a percentage. */
	commissionRateBps: BasisPoints | null;
	commissionError: string | null;
	taxRateBps: BasisPoints;
	/** What the preview takes off from and takes off: zero when empty, null when unreadable. */
	amountCents: Cents | null;
	materialCents: Cents | null;
	/**
	 * Null while the amount, the material or the commission cannot be read: a
	 * number that will not be saved is not shown.
	 */
	preview: Forecast | null;
}

/**
 * The rates and the forecast the form shows while it is filled, all from the
 * domain functions the server uses (`commissionRateToFreeze`, `forecast`).
 */
export function previewTerms(
	draft: AppointmentDraft,
	partner: PartnerOption | null,
	appointment: AppointmentView | undefined,
	clinicTaxRateBps: BasisPoints,
): PreviewTerms {
	const untouchedRateBps = commissionRateToFreeze({ partner, previous: appointment });
	const taxRateBps = appointment?.taxRateBps ?? clinicTaxRateBps;
	const { unreadable } = draft;
	const amountCents = unreadable.amount ? null : (draft.amountCents ?? 0);
	const materialCents = unreadable.material ? null : (draft.materialCents ?? 0);
	const base = {
		amountCents,
		materialCents,
		untouchedRateBps,
		partnerRateBps: partner?.commissionRateBps ?? null,
		taxRateBps,
	};
	const typed = typedCommission(draft, partner);
	if ("error" in typed) {
		return {
			...base,
			commissionRateBps: null,
			commissionError: typed.error,
			preview: null,
		};
	}
	const commissionRateBps = commissionRateToFreeze({
		partner,
		previous: appointment,
		overrideBps: typed.value,
	});
	const { hasInvoice } = draft;
	const preview =
		amountCents === null || materialCents === null
			? null
			: forecast({
					amountCents,
					materialCents,
					hasInvoice,
					taxRateBps,
					commissionRateBps,
				});
	return { ...base, commissionRateBps, commissionError: null, preview };
}

/**
 * What the form must warn about before saving: an amount below what was
 * received (already, or by "recebido agora"), a date far from today, and an
 * unusual invoice.
 *
 * Example: editing an appointment with 300,00 received down to 250,00 → one
 * "overpayment" of 50,00.
 */
export function draftConcerns(
	draft: AppointmentDraft,
	appointment: AppointmentView | undefined,
	today: IsoDate,
	invoiceCount = 0,
): Concern[] {
	const { amountCents, invoice } = draft;
	if (amountCents === null) return [];
	const already = appointment?.settlement.receivedCents ?? 0;
	const asked = asksForInvoice(draft, appointment, invoiceCount) ? invoice : null;
	const concerns = appointmentConcerns({
		amountCents,
		receivedCents: already + (receivedNowCents(draft) ?? 0),
		date: draft.date,
		today,
	});
	return [...concerns, ...invoiceDraftConcerns(asked, amountCents, today)];
}

/**
 * Whether the draft has material to pass on but no partner to pass it to. It
 * is allowed (the amount leaves the profit and shows as "Sem parceiro" in the
 * month's transfers), but it is usually a partner left unchosen.
 *
 * Example: `materialWithoutPartner({ materialCents: 5000, partnerId: "" })` → `true`.
 */
export function materialWithoutPartner(
	draft: Pick<AppointmentDraft, "materialCents" | "partnerId">,
): boolean {
	return (draft.materialCents ?? 0) > 0 && draft.partnerId === "";
}
