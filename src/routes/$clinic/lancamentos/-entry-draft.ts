/**
 * What the entry form keeps while it is filled and how it becomes the input of
 * the use cases. No React here: the form component only wires these.
 */
import { readMoney } from "../../../components/money-input.tsx";
import type { SelectOption } from "../../../components/option-select.tsx";
import type { PickedPatient } from "../../../components/patient-picker.tsx";
import type { IsoDate } from "../../../core/domain/dates.ts";
import { parseHours } from "../../../core/domain/duration.ts";
import {
	commissionRateToFreeze,
	type EntryKind,
	type Forecast,
	forecast,
} from "../../../core/domain/entry.ts";
import {
	type BasisPoints,
	type Cents,
	parsePercent,
} from "../../../core/domain/money.ts";
import type { CreateEntryInput, EntryView } from "../../../core/use-cases/entries.ts";

export interface Named {
	id: string;
	name: string;
	active: boolean;
}

export interface PartnerOption extends Named {
	commissionRateBps: BasisPoints;
}

export interface EntryFormOptions {
	today: IsoDate;
	/** The clinic's tax rate today; a new entry freezes it. */
	taxRateBps: BasisPoints;
	partners: PartnerOption[];
	procedures: Named[];
	payers: Named[];
}

/** What a new entry starts with (shortcuts from other screens). */
export interface EntryFormStart {
	kind?: EntryKind;
	payerId?: string;
	patient?: PickedPatient;
}

/** The fields the preview depends on; the others are read on submit. */
export interface EntryDraft {
	kind: EntryKind;
	patient: PickedPatient | null;
	partnerId: string;
	amountCents: Cents | null;
	materialCents: Cents | null;
	hasInvoice: boolean;
	/** What was typed in the commission field; null while untouched. */
	commissionText: string | null;
}

export type ReadResult<T> = { value: T } | { error: string };

/** Active records, plus the one the entry already points to. */
export function pickable(
	items: Named[],
	currentId: string | null | undefined,
): SelectOption[] {
	return items
		.filter((item) => item.active || item.id === currentId)
		.map((item) => ({ value: item.id, label: item.name }));
}

export function initialDraft(
	entry: EntryView | undefined,
	start: EntryFormStart,
): EntryDraft {
	const patient =
		entry?.patientId && entry.patientName
			? { id: entry.patientId, name: entry.patientName }
			: null;
	return {
		kind: entry?.kind ?? start.kind ?? "appointment",
		patient: patient ?? start.patient ?? null,
		partnerId: entry?.partnerId ?? "",
		amountCents: entry?.amountCents ?? null,
		materialCents: entry?.materialCents ?? null,
		hasInvoice: entry?.hasInvoice ?? false,
		commissionText: null,
	};
}

/** The commission typed for this entry, or null when the field was left alone. */
export function typedCommission(draft: EntryDraft): ReadResult<BasisPoints | null> {
	const text = draft.commissionText?.trim() ?? "";
	if (draft.partnerId === "" || text === "") return { value: null };
	const bps = parsePercent(text);
	if (bps === null)
		return { error: "Comissão inválida. Use um número como 40 ou 37,5." };
	return { value: bps };
}

/** An optional amount field: empty is zero. */
function optionalMoney(value: FormDataEntryValue | null): ReadResult<Cents> {
	if (typeof value !== "string" || value.trim() === "") return { value: 0 };
	const cents = readMoney(value);
	if (cents === null)
		return { error: "Material a repassar inválido. Use um número como 50,00." };
	return { value: cents };
}

/** The contracted hours as minutes; empty is "not informed". */
function optionalHours(value: FormDataEntryValue | null): ReadResult<number | null> {
	if (typeof value !== "string" || value.trim() === "") return { value: null };
	const minutes = parseHours(value);
	if (minutes === null)
		return { error: "Horas inválidas. Use um número como 20 ou 1,5." };
	return { value: minutes };
}

/** Turns the form into what the use case takes; field rules stay in the use case. */
export function readEntryInput(
	form: FormData,
	draft: EntryDraft,
): ReadResult<CreateEntryInput> {
	if (draft.amountCents === null) {
		return { error: "Valor inválido. Use um número como 250,00." };
	}
	const material = optionalMoney(form.get("material"));
	if ("error" in material) return material;
	const commission = typedCommission(draft);
	if ("error" in commission) return commission;
	const hours = optionalHours(form.get("hours"));
	if ("error" in hours) return hours;
	const text = (name: string) => String(form.get(name) ?? "");
	const common = {
		date: text("date"),
		partnerId: draft.partnerId,
		amountCents: draft.amountCents,
		hasInvoice: draft.hasInvoice,
		materialCents: material.value,
		commissionRateBps: commission.value,
		notes: text("notes"),
	};
	if (draft.kind === "appointment") {
		const patientId = draft.patient?.id ?? "";
		return {
			value: {
				...common,
				kind: "appointment",
				patientId,
				procedureId: text("procedureId"),
			},
		};
	}
	return {
		value: {
			...common,
			kind: "contract",
			payerId: text("payerId"),
			description: text("description"),
			durationMinutes: hours.value,
		},
	};
}

export interface PreviewTerms {
	/** The rate the server will freeze if the commission field is left alone. */
	untouchedRateBps: BasisPoints;
	commissionRateBps: BasisPoints;
	taxRateBps: BasisPoints;
	preview: Forecast;
}

/**
 * The rates and the forecast the form shows while it is filled, all from the
 * domain functions the server uses (`commissionRateToFreeze`, `forecast`).
 */
export function previewTerms(
	draft: EntryDraft,
	partner: PartnerOption | null,
	entry: EntryView | undefined,
	clinicTaxRateBps: BasisPoints,
): PreviewTerms {
	const untouchedRateBps = commissionRateToFreeze({ partner, previous: entry });
	const typed = typedCommission(draft);
	const overrideBps = "value" in typed ? typed.value : null;
	const commissionRateBps = commissionRateToFreeze({
		partner,
		previous: entry,
		overrideBps,
	});
	const taxRateBps = entry?.taxRateBps ?? clinicTaxRateBps;
	const preview = forecast({
		amountCents: draft.amountCents ?? 0,
		materialCents: draft.materialCents ?? 0,
		hasInvoice: draft.hasInvoice,
		taxRateBps,
		commissionRateBps,
	});
	return { untouchedRateBps, commissionRateBps, taxRateBps, preview };
}
