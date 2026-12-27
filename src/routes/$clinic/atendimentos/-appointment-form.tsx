import { useNavigate, useRouter } from "@tanstack/react-router";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ConcernWarnings, SAVE_ANYWAY } from "../../../components/concern-warnings.tsx";
import { FormField } from "../../../components/form-field.tsx";
import { LimitedTextarea } from "../../../components/limited-field.tsx";
import { Input } from "../../../components/ui/input.tsx";
import { useAppointmentChoices } from "../../../components/use-clinic.ts";
import { useDirtyGuard } from "../../../components/use-dirty-guard.ts";
import { concernsKey, mustConfirm } from "../../../core/domain/confirmation.ts";
import { newId } from "../../../core/domain/id.ts";
import { TEXT_LIMITS } from "../../../core/domain/text.ts";
import type { AppointmentView } from "../../../core/use-cases/appointments.ts";
import { focusFirstInvalid } from "../../../lib/focus-invalid.ts";
import {
	addAppointment,
	saveAppointment,
} from "../../../server/appointments.functions.ts";
import {
	type AppointmentDraft,
	type AppointmentFormOptions,
	type AppointmentFormStart,
	type AppointmentInputFields,
	draftConcerns,
	initialDraft,
	pickable,
	previewTerms,
	readAppointmentInput,
	rememberedStart,
} from "./-appointment-draft.ts";
import {
	AppointmentFields,
	FormFooter,
	MoneyTermsFields,
	ReceivedNowFields,
} from "./-appointment-form-fields.tsx";

type Saved = { id: string } | { error: string; conflict: boolean };

/** Ids of what this form creates, made once so a repeated save is harmless. */
function newIds(): { appointmentId: string; receiptId: string } {
	return { appointmentId: newId(), receiptId: newId() };
}

/**
 * Create and edit form of an appointment, with the live preview of tax, commission,
 * transfer and profit. Editing keeps the rates frozen on the appointment: the tax
 * rate always, the commission while the partner is the same and nothing is
 * typed in its field. Receipts already registered keep their own terms.
 *
 * A new appointment starts with the last partner, payment method and invoice choice
 * made on this device, and may register a receipt at once ("Recebido agora").
 * Leaving with something typed asks first; an amount below what was received
 * or a date far from today is saved only after a confirmation.
 */
export function AppointmentForm({
	clinic,
	options,
	appointment,
	receiptCount = 0,
	invoiceCount = 0,
	start = {},
}: {
	clinic: string;
	options: AppointmentFormOptions;
	appointment?: AppointmentView;
	/** How many receipts the appointment being edited already has. */
	receiptCount?: number;
	/** How many invoices it already has. */
	invoiceCount?: number;
	start?: AppointmentFormStart;
}) {
	const navigate = useNavigate();
	const router = useRouter();
	const choices = useAppointmentChoices();
	const [ids] = useState(newIds);
	const [draft, setDraft] = useState(() =>
		initialDraft(appointment, start, options.today),
	);
	const [dirty, setDirty] = useState(false);
	const [pending, setPending] = useState(false);
	/** Set synchronously: two taps in the same tick must not save twice. */
	const submitting = useRef(false);
	const [failure, setFailure] = useState<{ error: string; conflict: boolean } | null>(
		null,
	);
	const [confirmedKey, setConfirmedKey] = useState<string | null>(null);
	const releaseGuard = useDirtyGuard(dirty);

	const change = (changes: Partial<AppointmentDraft>) => {
		setDirty(true);
		setDraft((current) => ({ ...current, ...changes }));
	};

	// The device's last choices, applied after mount: the server renders this
	// page too and has no device. They do not make the form dirty.
	const isNew = appointment === undefined;
	// biome-ignore lint/correctness/useExhaustiveDependencies: only once, when the form opens
	useEffect(() => {
		if (!isNew) return;
		const remembered = rememberedStart(choices.read(), options);
		setDraft((current) => ({ ...current, ...remembered }));
	}, []);

	const partner = options.partners.find((item) => item.id === draft.partnerId) ?? null;
	const terms = previewTerms(draft, partner, appointment, options.taxRateBps);
	const concerns = draftConcerns(draft, appointment, options.today, invoiceCount);
	const confirmed = concerns.length > 0 && !mustConfirm(concerns, confirmedKey);

	async function save(input: AppointmentInputFields): Promise<Saved> {
		const data = appointment
			? await saveAppointment({
					data: {
						clinicSlug: clinic,
						input: { ...input, id: appointment.id, version: appointment.version },
					},
				})
			: await addAppointment({
					data: { clinicSlug: clinic, input: withIds(input, ids) },
				});
		if (!data.ok) return { error: data.message, conflict: data.code === "conflict" };
		return { id: appointment?.id ?? ids.appointmentId };
	}

	function remember() {
		if (!isNew) return;
		choices.remember({
			partnerId: draft.partnerId,
			hasInvoice: draft.hasInvoice,
			...(draft.hasInvoice ? { invoiceIssued: draft.invoice.issued } : {}),
			...(draft.receivedNow ? { paymentMethodId: draft.paymentMethodId } : {}),
		});
	}

	async function saveAndLeave(input: AppointmentInputFields, form: HTMLFormElement) {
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
			to: "/$clinic/atendimentos/$appointmentId",
			params: { clinic, appointmentId: saved.id },
		});
		toast.success(appointment ? "Atendimento salvo." : "Atendimento criado.");
	}

	async function onSubmit(event: FormEvent<HTMLFormElement>) {
		// The patient dialog's own form bubbles its submit up to here.
		if (event.target !== event.currentTarget) return;
		event.preventDefault();
		if (submitting.current) return;
		const form = event.currentTarget;
		const read = readAppointmentInput(
			new FormData(form),
			draft,
			partner,
			appointment,
			invoiceCount,
		);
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
		// The route keys this form by the appointment's version: it starts over.
		await router.invalidate();
	}

	return (
		<form
			method="post"
			className="flex max-w-xl flex-col gap-4"
			onSubmit={onSubmit}
			onChange={() => setDirty(true)}
		>
			{appointment && receiptCount > 0 ? <ReceiptsNotice count={receiptCount} /> : null}
			<div className="grid gap-4 sm:grid-cols-2">
				<FormField label="Data" htmlFor="appointment-date">
					<Input
						id="appointment-date"
						name="date"
						type="date"
						value={draft.date}
						onChange={(event) => change({ date: event.currentTarget.value })}
						required
					/>
				</FormField>
			</div>
			<AppointmentFields
				clinic={clinic}
				patient={draft.patient}
				onPatient={(patient) => change({ patient })}
				procedures={pickable(options.procedures, appointment?.procedureId)}
				procedureId={appointment?.procedureId ?? ""}
			/>
			<MoneyTermsFields
				appointment={appointment}
				invoiceCount={invoiceCount}
				draft={draft}
				change={change}
				partners={pickable(options.partners, appointment?.partnerId)}
				hasPartner={partner !== null}
				terms={terms}
				today={options.today}
			/>
			{isNew ? (
				<ReceivedNowFields
					draft={draft}
					change={change}
					paymentMethods={pickable(options.paymentMethods, null)}
				/>
			) : null}
			<FormField label="Observações" htmlFor="appointment-notes">
				<LimitedTextarea
					id="appointment-notes"
					name="notes"
					defaultValue={appointment?.notes ?? ""}
					limit={TEXT_LIMITS.text}
					rows={3}
				/>
			</FormField>
			<ConcernWarnings concerns={concerns} subject="appointment" />
			<FormFooter
				clinic={clinic}
				appointment={appointment}
				error={failure?.error ?? null}
				onReload={failure?.conflict ? reload : null}
				pending={pending}
				saveLabel={confirmed ? SAVE_ANYWAY : "Salvar"}
			/>
		</form>
	);
}

/** The create input with the ids this form made for the appointment and its receipt. */
function withIds(
	input: AppointmentInputFields,
	ids: { appointmentId: string; receiptId: string },
) {
	const receivedNow = input.receivedNow
		? { ...input.receivedNow, id: ids.receiptId }
		: null;
	return { ...input, id: ids.appointmentId, receivedNow };
}

function ReceiptsNotice({ count }: { count: number }) {
	const kept =
		count === 1
			? "o recebimento já registrado mantém"
			: `os ${count} já registrados mantêm`;
	return (
		<p role="note" className="rounded-md border bg-muted/40 p-3 text-sm">
			As mudanças valem para os próximos recebimentos; {kept} a comissão.
		</p>
	);
}
