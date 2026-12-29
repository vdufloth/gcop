import { useRouter } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { CancelLink } from "../../../../components/cancel-link.tsx";
import { CheckedInput } from "../../../../components/checked-input.tsx";
import { ConfirmDialog } from "../../../../components/confirm-dialog.tsx";
import { failureOf } from "../../../../components/form-dialog.tsx";
import { FieldErrorsProvider, FormField } from "../../../../components/form-field.tsx";
import { FormInput } from "../../../../components/form-input.tsx";
import { FormRefusal } from "../../../../components/form-refusal.tsx";
import {
	HomonymWarning,
	type PatientIdentity,
} from "../../../../components/homonym-warning.tsx";
import {
	LimitedInput,
	LimitedTextarea,
} from "../../../../components/limited-field.tsx";
import { OptionSelect } from "../../../../components/option-select.tsx";
import { Button } from "../../../../components/ui/button.tsx";
import { useClinicOptions } from "../../../../components/use-clinic.ts";
import { useDirtyGuard } from "../../../../components/use-dirty-guard.ts";
import { useLeaveSaved } from "../../../../components/use-leave-form.ts";
import { SAVE_FAILED } from "../../../../components/use-one-tap.ts";
import { useRefusal } from "../../../../components/use-refusal.ts";
import { FOCUS_FIRST, FOCUS_HOME } from "../../../../components/use-return-focus.ts";
import { restartScreen } from "../../../../components/use-screen-focus.ts";
import { formatCpf } from "../../../../core/domain/cpf.ts";
import { EARLIEST_BIRTH_DATE } from "../../../../core/domain/dates.ts";
import { MAX_GUARDIANS } from "../../../../core/domain/guardian.ts";
import { TEXT_LIMITS } from "../../../../core/domain/text.ts";
import { formatZipCode } from "../../../../core/domain/zip-code.ts";
import type { PatientDetail } from "../../../../core/use-cases/patients.ts";
import { failureText } from "../../../../lib/session-gate.ts";
import { toast } from "../../../../lib/toasts.ts";
import { writtenCpf, writtenZipCode } from "../../../../lib/written.ts";
import { savePatient } from "../../../../server/patients.functions.ts";
import { GuardianFields } from "./-guardian-fields.tsx";
import { RefusedFields } from "./-refused-fields.tsx";
import {
	blockTitles,
	contactBlock,
	fieldIds,
	fieldNames,
	type GuardianBlock,
	guardianBlocks,
	isBlockWritten,
	isContactBlank,
	registrationOf,
	SEX_LABELS,
} from "./-registration-draft.ts";

const SEX_OPTIONS = Object.entries(SEX_LABELS).map(([value, label]) => ({
	value,
	label,
}));

const BLANK_CONTACT =
	"O contato da clínica está em branco. Preencha os dados dele ou escolha outro responsável.";

/**
 * The whole registration of a patient: personal data, address and guardians.
 * Only the name is required. Renaming onto another patient's name asks for a
 * confirmation, and leaving with something typed asks first.
 */
export function RegistrationForm({
	clinic,
	patient,
}: {
	clinic: string;
	patient: PatientDetail;
}) {
	const leaveSaved = useLeaveSaved();
	const router = useRouter();
	const [blocks, setBlocks] = useState(() => guardianBlocks(patient.guardians));
	const [contactKey, setContactKey] = useState(() => contactBlock(blocks));
	const [duplicates, setDuplicates] = useState<PatientIdentity[]>([]);
	/** The block whose removal is asked about; it stays while the question goes away. */
	const [removing, setRemoving] = useState({ key: "", title: "", name: "" });
	const [asking, setAsking] = useState(false);
	const titles = blockTitles(blocks);
	const [dirty, setDirty] = useState(false);
	const [pending, setPending] = useState(false);
	/** Set synchronously: two taps in the same tick must not save twice. */
	const submitting = useRef(false);
	const added = useRef(0);
	const addButton = useRef<HTMLButtonElement>(null);
	/** The person picked the contact, instead of leaving the one it opened with. */
	const contactPicked = useRef(false);
	const warning = useRef<HTMLDivElement>(null);
	const formRef = useRef<HTMLFormElement>(null);
	const refusal = useRefusal(formRef, { focusMessage: true });
	const releaseGuard = useDirtyGuard(dirty);
	const page = {
		to: "/$clinic/pacientes/$patientId",
		params: { clinic, patientId: patient.id },
	} as const;

	function addGuardian() {
		added.current += 1;
		const block: GuardianBlock = {
			key: `added${added.current}`,
			relationship: "other",
			fixed: false,
			added: true,
		};
		setBlocks((current) => [...current, block]);
		setDirty(true);
	}

	function removeGuardian(key: string) {
		const left = blocks.filter((block) => block.key !== key);
		setBlocks(left);
		if (contactKey === key) {
			setContactKey(contactBlock(left));
			contactPicked.current = false;
		}
		setDirty(true);
	}

	/** Removes a blank block at once; one with something typed asks first. */
	function askToRemove(key: string) {
		const form = formRef.current ? new FormData(formRef.current) : new FormData();
		if (isBlockWritten(form, key)) {
			const name = String(form.get(`${key}.name`) ?? "").trim();
			setRemoving({ key, title: (titles[key] ?? "").toLowerCase(), name });
			return setAsking(true);
		}
		removeGuardian(key);
		// The button pressed is gone with its block; "Adicionar" may be back only now.
		requestAnimationFrame(() => addButton.current?.focus());
	}

	// The warning of a homonym may be out of sight, down a long form.
	useEffect(() => {
		if (duplicates.length === 0) return;
		warning.current?.focus({ preventScroll: true });
		warning.current?.scrollIntoView({ block: "center" });
	}, [duplicates]);

	async function save(form: HTMLFormElement) {
		const registration = registrationOf(new FormData(form), blocks, contactKey);
		if (contactPicked.current && isContactBlank(registration.guardians)) {
			return refusal.refuse({ error: BLANK_CONTACT });
		}
		const result = await savePatient({
			data: {
				clinicSlug: clinic,
				input: {
					...registration,
					id: patient.id,
					version: patient.version,
					allowDuplicate: duplicates.length > 0,
				},
			},
		});
		if (!result.ok) return refusal.refuse(failureOf(result, fieldIds(blocks)));
		if (result.value.status === "duplicate") {
			refusal.clear();
			return setDuplicates(result.value.matches);
		}
		releaseGuard();
		// Fresh data first: the page must not open on what was cached.
		await router.invalidate();
		await leaveSaved(page);
		toast.success("Paciente salvo.");
	}

	async function onSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (submitting.current || refusal.refuseInvalid()) return;
		submitting.current = true;
		const form = event.currentTarget;
		setPending(true);
		try {
			await save(form);
		} catch (error) {
			refusal.refuse({ error: failureText(error, SAVE_FAILED) });
		} finally {
			submitting.current = false;
			setPending(false);
		}
	}

	async function reload() {
		await router.invalidate({ sync: true });
		restartScreen();
	}

	const saveLabel = duplicates.length > 0 ? "Salvar mesmo assim" : "Salvar";
	const form = (
		<form
			ref={formRef}
			method="post"
			noValidate
			// Once a block was removed, the focus goes to "Adicionar".
			{...FOCUS_HOME}
			className="flex flex-col gap-6"
			onSubmit={onSubmit}
			onChange={(event) => {
				setDirty(true);
				refusal.edited(event.target);
			}}
		>
			<FieldErrorsProvider value={refusal.fieldErrors}>
				<PersonalFields patient={patient} onRename={() => setDuplicates([])} />
				{blocks.map((block) => (
					<GuardianFields
						key={block.key}
						block={block}
						title={titles[block.key] ?? ""}
						contact={block.key === contactKey}
						onContact={() => {
							contactPicked.current = true;
							setContactKey(block.key);
						}}
						onRemove={() => askToRemove(block.key)}
					/>
				))}
				{blocks.length < MAX_GUARDIANS ? (
					<div className="flex flex-wrap items-center gap-3">
						<Button
							ref={addButton}
							{...FOCUS_FIRST}
							type="button"
							variant="outline"
							size="sm"
							onClick={addGuardian}
						>
							<Plus aria-hidden="true" />
							Adicionar outro responsável
						</Button>
						<span className="text-sm text-muted-foreground">Avó, tia, tutor…</span>
					</div>
				) : (
					<p className="text-sm text-muted-foreground">
						São no máximo {MAX_GUARDIANS} responsáveis.
					</p>
				)}
				<FormField label="Observações" htmlFor="patient-notes">
					<LimitedTextarea
						id="patient-notes"
						name="notes"
						defaultValue={patient.notes ?? ""}
						limit={TEXT_LIMITS.text}
						rows={3}
					/>
				</FormField>
			</FieldErrorsProvider>
			{duplicates.length > 0 ? (
				<div ref={warning} tabIndex={-1} className="outline-none">
					<HomonymWarning clinic={clinic} homonyms={duplicates} saveLabel="Salvar" />
				</div>
			) : null}
			<RefusedFields errors={refusal.fieldErrors.errors} names={fieldNames(blocks)} />
			<FormRefusal
				refusal={refusal}
				pending={pending}
				// The route keys this form by the patient's version: it starts over.
				onReload={() => void reload()}
				conflictNote="O que você digitou aqui será perdido."
			/>
			<div className="flex justify-end gap-2 border-t pt-4">
				<CancelLink {...page} disabled={pending} />
				{/* Not `disabled`: the focus would go to the page while it saves. */}
				<Button
					type="submit"
					aria-disabled={pending}
					className="aria-disabled:opacity-50"
				>
					{pending ? "Salvando…" : saveLabel}
				</Button>
			</div>
		</form>
	);
	return (
		<>
			{form}
			{/* Beside the form, not in it: what it submits would submit the form too. */}
			<ConfirmDialog
				open={asking}
				onOpenChange={setAsking}
				title={`Remover ${removing.title}?`}
				destructive
				description={`${removing.name ? `${removing.name}: o` : "O"} que está escrito neste bloco será descartado. O cadastro só muda quando você salvar.`}
				confirmLabel="Remover"
				onConfirm={async () => {
					removeGuardian(removing.key);
					return "done";
				}}
			/>
		</>
	);
}

/** Name, sex, birth date, CPF and address: a grid of six columns on wide screens. */
function PersonalFields({
	patient,
	onRename,
}: {
	patient: PatientDetail;
	onRename: () => void;
}) {
	const { today } = useClinicOptions();
	const text = (field: "address" | "district" | "city", label: string) => (
		<FormField label={label} htmlFor={`patient-${field}`}>
			<LimitedInput
				id={`patient-${field}`}
				name={field}
				defaultValue={patient[field] ?? ""}
				limit={TEXT_LIMITS.name}
				autoComplete="off"
			/>
		</FormField>
	);
	return (
		<div className="grid grid-cols-6 gap-4">
			<div className="col-span-6 sm:col-span-4">
				<FormField label="Nome" htmlFor="patient-name">
					<LimitedInput
						id="patient-name"
						name="name"
						defaultValue={patient.name}
						limit={TEXT_LIMITS.name}
						autoComplete="off"
						required
						data-missing="Informe o nome."
						// A different name needs a new duplicate check.
						onChange={onRename}
					/>
				</FormField>
			</div>
			<div className="col-span-6 sm:col-span-2">
				<FormField label="Sexo" htmlFor="patient-sex">
					<OptionSelect
						id="patient-sex"
						name="sex"
						defaultValue={patient.sex ?? ""}
						emptyLabel="Não informado"
						options={SEX_OPTIONS}
					/>
				</FormField>
			</div>
			<div className="col-span-6 sm:col-span-2">
				<FormField label="Data de nascimento" htmlFor="patient-birth-date">
					<FormInput
						id="patient-birth-date"
						name="birthDate"
						type="date"
						min={EARLIEST_BIRTH_DATE}
						max={today}
						defaultValue={patient.birthDate ?? ""}
					/>
				</FormField>
			</div>
			<div className="col-span-6 sm:col-span-2">
				<FormField label="CPF" htmlFor="patient-cpf">
					<CheckedInput
						id="patient-cpf"
						name="cpf"
						inputMode="numeric"
						defaultValue={patient.cpf ? formatCpf(patient.cpf) : ""}
						check={writtenCpf}
						message="CPF inválido."
						autoComplete="off"
					/>
				</FormField>
			</div>
			<div className="col-span-6 sm:col-span-2">
				<FormField label="CEP" htmlFor="patient-zip-code">
					<CheckedInput
						id="patient-zip-code"
						name="zipCode"
						inputMode="numeric"
						defaultValue={patient.zipCode ? formatZipCode(patient.zipCode) : ""}
						check={writtenZipCode}
						message="CEP inválido: são 8 números."
						autoComplete="off"
					/>
				</FormField>
			</div>
			<div className="col-span-6 sm:col-span-4">{text("address", "Endereço")}</div>
			<div className="col-span-2">
				<FormField label="Número" htmlFor="patient-address-number">
					<LimitedInput
						id="patient-address-number"
						name="addressNumber"
						defaultValue={patient.addressNumber ?? ""}
						limit={TEXT_LIMITS.addressNumber}
						autoComplete="off"
					/>
				</FormField>
			</div>
			<div className="col-span-4 sm:col-span-3">{text("district", "Bairro")}</div>
			<div className="col-span-6 sm:col-span-3">{text("city", "Cidade")}</div>
		</div>
	);
}
