import { useNavigate, useRouter } from "@tanstack/react-router";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { ConcernWarnings, SAVE_ANYWAY } from "../../../components/concern-warnings.tsx";
import { failureOf } from "../../../components/form-dialog.tsx";
import { FieldErrorsProvider, FormField } from "../../../components/form-field.tsx";
import { FormInput } from "../../../components/form-input.tsx";
import { LimitedTextarea } from "../../../components/limited-field.tsx";
import { elsewhere } from "../../../components/saved-elsewhere.ts";
import { useAppointmentChoices } from "../../../components/use-clinic.ts";
import { useDirtyGuard } from "../../../components/use-dirty-guard.ts";
import { useLeaveSaved } from "../../../components/use-leave-form.ts";
import { SAVE_FAILED } from "../../../components/use-one-tap.ts";
import { type Refusal, useRefusal } from "../../../components/use-refusal.ts";
import { toastSaved } from "../../../components/use-saved.ts";
import { restartScreen } from "../../../components/use-screen-focus.ts";
import { concernsKey, mustConfirm } from "../../../core/domain/confirmation.ts";
import { monthOf, type YearMonth } from "../../../core/domain/dates.ts";
import { newId } from "../../../core/domain/id.ts";
import { TEXT_LIMITS } from "../../../core/domain/text.ts";
import type { AppointmentView } from "../../../core/use-cases/appointments.ts";
import { failureText } from "../../../lib/session-gate.ts";
import {
	addAppointment,
	saveAppointment,
} from "../../../server/appointments.functions.ts";
import {
	APPOINTMENT_FIELD_IDS,
	type AppointmentDraft,
	type AppointmentFormOptions,
	type AppointmentFormStart,
	type AppointmentInputFields,
	amountForProcedure,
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
	SidePreview,
} from "./-appointment-form-fields.tsx";

type Saved = { id: string } | { refusal: Refusal };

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
 * Choosing a procedure fills in its usual price while the amount is empty. From
 * `lg` on the preview and the buttons stay beside the fields.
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
	const leaveSaved = useLeaveSaved();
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
	const formRef = useRef<HTMLFormElement>(null);
	const refusal = useRefusal(formRef, { focusMessage: true });
	const [confirmedKey, setConfirmedKey] = useState<string | null>(null);
	const releaseGuard = useDirtyGuard(dirty);

	const change = (changes: Partial<AppointmentDraft>) => {
		setDirty(true);
		refusal.edited();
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

	function chooseProcedure(procedureId: string) {
		const form = formRef.current;
		const written = String((form && new FormData(form).get("amount")) ?? "");
		const procedure = options.procedures.find((item) => item.id === procedureId);
		const filled = amountForProcedure(draft, written, procedure ?? null);
		if (filled.amountFill === undefined) return;
		change(filled);
		// Written by the app, it fires no change event of its own.
		refusal.fieldErrors.clearField(APPOINTMENT_FIELD_IDS.amountCents);
	}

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
		if (!data.ok) {
			return { refusal: failureOf(data, APPOINTMENT_FIELD_IDS) };
		}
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

	async function saveAndLeave(input: AppointmentInputFields) {
		const saved = await save(input);
		if ("refusal" in saved) return refusal.refuse(saved.refusal);
		remember();
		releaseGuard();
		// Fresh data first: the detail must not open on what was cached.
		await router.invalidate();
		await leaveSaved({
			to: "/$clinic/atendimentos/$appointmentId",
			params: { clinic, appointmentId: saved.id },
		});
		// The list opens on the current month; an edit is news when it changed month.
		const listed = {
			month: monthOf(appointment?.date ?? options.today),
			open: (month: YearMonth) =>
				void navigate({
					to: "/$clinic/atendimentos",
					params: { clinic },
					search: { month },
				}),
		};
		toastSaved(
			appointment ? "Atendimento salvo." : "Atendimento criado.",
			elsewhere(input.date, listed),
		);
	}

	async function onSubmit(event: FormEvent<HTMLFormElement>) {
		// The patient dialog's own form bubbles its submit up to here.
		if (event.target !== event.currentTarget) return;
		event.preventDefault();
		if (submitting.current) return;
		const read = readAppointmentInput(
			new FormData(event.currentTarget),
			draft,
			partner,
			appointment,
			invoiceCount,
		);
		if (refusal.refuseInvalid("fields" in read ? read.fields : {})) return;
		if ("fields" in read) return;
		if (mustConfirm(concerns, confirmedKey)) {
			refusal.clear();
			return setConfirmedKey(concernsKey(concerns));
		}
		submitting.current = true;
		setPending(true);
		try {
			await saveAndLeave(read.value);
		} catch (error) {
			refusal.refuse({ error: failureText(error, SAVE_FAILED) });
		} finally {
			submitting.current = false;
			setPending(false);
		}
	}

	async function reload() {
		// The route keys this form by the appointment's version: it starts over.
		await router.invalidate({ sync: true });
		restartScreen();
	}

	return (
		<form
			ref={formRef}
			method="post"
			noValidate
			className="flex max-w-xl flex-col gap-4 lg:grid lg:max-w-none lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-8"
			onSubmit={onSubmit}
			onChange={(event) => {
				setDirty(true);
				refusal.edited(event.target);
			}}
		>
			<div className="flex min-w-0 flex-col gap-4">
				<FieldErrorsProvider value={refusal.fieldErrors}>
					{appointment && receiptCount > 0 ? (
						<ReceiptsNotice count={receiptCount} />
					) : null}
					<div className="grid gap-4 sm:grid-cols-2">
						<FormField label="Data" htmlFor="appointment-date">
							<FormInput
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
						onProcedure={chooseProcedure}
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
				</FieldErrorsProvider>
			</div>
			{/* Beside the fields from `lg` on, always in sight; under them before that. */}
			<div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-6">
				<SidePreview draft={draft} terms={terms} partnerName={partner?.name ?? null} />
				<ConcernWarnings concerns={concerns} subject="appointment" />
				<FormFooter
					clinic={clinic}
					appointment={appointment}
					refusal={refusal}
					onReload={reload}
					pending={pending}
					saveLabel={confirmed ? SAVE_ANYWAY : "Salvar"}
				/>
			</div>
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
