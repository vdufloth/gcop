import { useNavigate, useRouter } from "@tanstack/react-router";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ConcernWarnings, SAVE_ANYWAY } from "../../../components/concern-warnings.tsx";
import { FormField } from "../../../components/form-field.tsx";
import { LimitedTextarea } from "../../../components/limited-field.tsx";
import { OptionSelect } from "../../../components/option-select.tsx";
import { Input } from "../../../components/ui/input.tsx";
import { useEntryChoices } from "../../../components/use-clinic.ts";
import { useDirtyGuard } from "../../../components/use-dirty-guard.ts";
import { concernsKey, mustConfirm } from "../../../core/domain/confirmation.ts";
import type { EntryKind } from "../../../core/domain/entry.ts";
import { newId } from "../../../core/domain/id.ts";
import { TEXT_LIMITS } from "../../../core/domain/text.ts";
import type { EntryView } from "../../../core/use-cases/entries.ts";
import { focusFirstInvalid } from "../../../lib/focus-invalid.ts";
import { addEntry, saveEntry } from "../../../server/entries.functions.ts";
import {
	draftConcerns,
	type EntryDraft,
	type EntryFormOptions,
	type EntryFormStart,
	type EntryInputFields,
	initialDraft,
	pickable,
	previewTerms,
	readEntryInput,
	rememberedStart,
} from "./-entry-draft.ts";
import {
	AppointmentFields,
	ContractFields,
	FormFooter,
	MoneyTermsFields,
	ReceivedNowFields,
} from "./-entry-form-fields.tsx";
import { ENTRY_KIND_OPTIONS } from "./-entry-kinds.ts";

type Saved = { id: string } | { error: string; conflict: boolean };

/** Ids of what this form creates, made once so a repeated save is harmless. */
function newIds(): { entryId: string; receiptId: string } {
	return { entryId: newId(), receiptId: newId() };
}

/**
 * Create and edit form of an entry, with the live preview of tax, commission,
 * transfer and profit. Editing keeps the rates frozen on the entry: the tax
 * rate always, the commission while the partner is the same and nothing is
 * typed in its field. Receipts already registered keep their own terms.
 *
 * A new entry starts with the last partner, payment method and invoice choice
 * made on this device, and may register a receipt at once ("Recebido agora").
 * Leaving with something typed asks first; an amount below what was received
 * or a date far from today is saved only after a confirmation.
 */
export function EntryForm({
	clinic,
	options,
	entry,
	receiptCount = 0,
	start = {},
}: {
	clinic: string;
	options: EntryFormOptions;
	entry?: EntryView;
	/** How many receipts the entry being edited already has. */
	receiptCount?: number;
	start?: EntryFormStart;
}) {
	const navigate = useNavigate();
	const router = useRouter();
	const choices = useEntryChoices();
	const [ids] = useState(newIds);
	const [draft, setDraft] = useState(() => initialDraft(entry, start, options.today));
	const [dirty, setDirty] = useState(false);
	const [pending, setPending] = useState(false);
	/** Set synchronously: two taps in the same tick must not save twice. */
	const submitting = useRef(false);
	const [failure, setFailure] = useState<{ error: string; conflict: boolean } | null>(
		null,
	);
	const [confirmedKey, setConfirmedKey] = useState<string | null>(null);
	const releaseGuard = useDirtyGuard(dirty);

	const change = (changes: Partial<EntryDraft>) => {
		setDirty(true);
		setDraft((current) => ({ ...current, ...changes }));
	};

	// The device's last choices, applied after mount: the server renders this
	// page too and has no device. They do not make the form dirty.
	const isNew = entry === undefined;
	// biome-ignore lint/correctness/useExhaustiveDependencies: only once, when the form opens
	useEffect(() => {
		if (!isNew) return;
		const remembered = rememberedStart(choices.read(), options, draft.kind);
		setDraft((current) => ({ ...current, ...remembered }));
	}, []);

	const partner = options.partners.find((item) => item.id === draft.partnerId) ?? null;
	const terms = previewTerms(draft, partner, entry, options.taxRateBps);
	const concerns = draftConcerns(draft, entry, options.today);
	const confirmed = concerns.length > 0 && !mustConfirm(concerns, confirmedKey);

	async function save(input: EntryInputFields): Promise<Saved> {
		const data = entry
			? await saveEntry({
					data: {
						clinicSlug: clinic,
						input: { ...input, id: entry.id, version: entry.version },
					},
				})
			: await addEntry({
					data: { clinicSlug: clinic, input: withIds(input, ids) },
				});
		if (!data.ok) return { error: data.message, conflict: data.code === "conflict" };
		return { id: entry?.id ?? ids.entryId };
	}

	function remember() {
		if (!isNew) return;
		// A contract's partner and invoice are not what the next appointment
		// should start with (see `rememberedStart`).
		const ofAppointments =
			draft.kind === "appointment"
				? { partnerId: draft.partnerId, hasInvoice: draft.hasInvoice }
				: {};
		choices.remember({
			...ofAppointments,
			...(draft.receivedNow ? { paymentMethodId: draft.paymentMethodId } : {}),
		});
	}

	async function saveAndLeave(input: EntryInputFields, form: HTMLFormElement) {
		const saved = await save(input);
		if ("error" in saved) {
			setFailure(saved);
			return focusFirstInvalid(form);
		}
		remember();
		releaseGuard();
		// Fresh data first: the detail must not open on what was cached.
		await router.invalidate();
		await navigate({
			to: "/$clinic/lancamentos/$entryId",
			params: { clinic, entryId: saved.id },
		});
		toast.success(entry ? "Lançamento salvo." : "Lançamento criado.");
	}

	async function onSubmit(event: FormEvent<HTMLFormElement>) {
		// The patient dialog's own form bubbles its submit up to here.
		if (event.target !== event.currentTarget) return;
		event.preventDefault();
		if (submitting.current) return;
		const form = event.currentTarget;
		const read = readEntryInput(new FormData(form), draft, partner);
		if ("error" in read) return setFailure({ error: read.error, conflict: false });
		if (mustConfirm(concerns, confirmedKey)) {
			setFailure(null);
			return setConfirmedKey(concernsKey(concerns));
		}
		submitting.current = true;
		setPending(true);
		setFailure(null);
		try {
			await saveAndLeave(read.value, form);
		} catch {
			setFailure({
				error: "Não foi possível salvar. Tente de novo.",
				conflict: false,
			});
		} finally {
			submitting.current = false;
			setPending(false);
		}
	}

	async function reload() {
		// The route keys this form by the entry's version: it starts over.
		await router.invalidate();
	}

	return (
		<form
			method="post"
			className="flex max-w-xl flex-col gap-4"
			onSubmit={onSubmit}
			onChange={() => setDirty(true)}
		>
			{entry && receiptCount > 0 ? <ReceiptsNotice count={receiptCount} /> : null}
			<div className="grid gap-4 sm:grid-cols-2">
				<FormField label="Data" htmlFor="entry-date">
					<Input
						id="entry-date"
						name="date"
						type="date"
						value={draft.date}
						onChange={(event) => change({ date: event.currentTarget.value })}
						required
					/>
				</FormField>
				<FormField
					label="Tipo"
					htmlFor="entry-kind"
					hint={entry ? "O tipo não muda depois de criado." : undefined}
				>
					<OptionSelect
						id="entry-kind"
						value={draft.kind}
						disabled={entry !== undefined}
						options={ENTRY_KIND_OPTIONS}
						onChange={(event) =>
							change({ kind: event.currentTarget.value as EntryKind })
						}
					/>
				</FormField>
			</div>
			{draft.kind === "appointment" ? (
				<AppointmentFields
					clinic={clinic}
					patient={draft.patient}
					onPatient={(patient) => change({ patient })}
					procedures={pickable(options.procedures, entry?.procedureId)}
					procedureId={entry?.procedureId ?? ""}
				/>
			) : (
				<ContractFields
					payers={pickable(options.payers, entry?.payerId)}
					payerId={entry?.payerId ?? start.payerId ?? ""}
					description={entry?.description ?? ""}
					durationMinutes={entry?.durationMinutes ?? null}
				/>
			)}
			<MoneyTermsFields
				entry={entry}
				draft={draft}
				change={change}
				partners={pickable(options.partners, entry?.partnerId)}
				hasPartner={partner !== null}
				terms={terms}
			/>
			{isNew ? (
				<ReceivedNowFields
					draft={draft}
					change={change}
					paymentMethods={pickable(options.paymentMethods, null)}
				/>
			) : null}
			<FormField label="Observações" htmlFor="entry-notes">
				<LimitedTextarea
					id="entry-notes"
					name="notes"
					defaultValue={entry?.notes ?? ""}
					limit={TEXT_LIMITS.text}
					rows={3}
				/>
			</FormField>
			<ConcernWarnings concerns={concerns} subject="entry" />
			<FormFooter
				clinic={clinic}
				entry={entry}
				error={failure?.error ?? null}
				onReload={failure?.conflict ? reload : null}
				pending={pending}
				saveLabel={confirmed ? SAVE_ANYWAY : "Salvar"}
			/>
		</form>
	);
}

/** The create input with the ids this form made for the entry and its receipt. */
function withIds(input: EntryInputFields, ids: { entryId: string; receiptId: string }) {
	const receivedNow = input.receivedNow
		? { ...input.receivedNow, id: ids.receiptId }
		: null;
	return { ...input, id: ids.entryId, receivedNow };
}

function ReceiptsNotice({ count }: { count: number }) {
	const kept =
		count === 1
			? "o recebimento já registrado mantém"
			: `os ${count} já registrados mantêm`;
	return (
		<p role="note" className="rounded-md border bg-muted/40 p-3 text-sm">
			As mudanças valem para os próximos recebimentos; {kept} imposto e comissão.
		</p>
	);
}
