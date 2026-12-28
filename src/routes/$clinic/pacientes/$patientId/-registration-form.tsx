import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { CheckedInput } from "../../../../components/checked-input.tsx";
import { FormField } from "../../../../components/form-field.tsx";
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
import { Input } from "../../../../components/ui/input.tsx";
import { useDirtyGuard } from "../../../../components/use-dirty-guard.ts";
import { formatCpf } from "../../../../core/domain/cpf.ts";
import { MAX_GUARDIANS } from "../../../../core/domain/guardian.ts";
import { TEXT_LIMITS } from "../../../../core/domain/text.ts";
import { formatZipCode } from "../../../../core/domain/zip-code.ts";
import type { PatientDetail } from "../../../../core/use-cases/patients.ts";
import { focusFirstInvalid } from "../../../../lib/focus-invalid.ts";
import { savePatient } from "../../../../server/patients.functions.ts";
import { GuardianFields } from "./-guardian-fields.tsx";
import {
	contactBlock,
	type GuardianBlock,
	guardianBlocks,
	isContactBlank,
	registrationOf,
	SEX_LABELS,
	writtenCpf,
	writtenZipCode,
} from "./-registration-draft.ts";

const SEX_OPTIONS = Object.entries(SEX_LABELS).map(([value, label]) => ({
	value,
	label,
}));

type Failure = { error: string; conflict: boolean };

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
	const navigate = useNavigate();
	const router = useRouter();
	const [blocks, setBlocks] = useState(() => guardianBlocks(patient.guardians));
	const [contactKey, setContactKey] = useState(() => contactBlock(blocks));
	const [duplicates, setDuplicates] = useState<PatientIdentity[]>([]);
	const [dirty, setDirty] = useState(false);
	const [pending, setPending] = useState(false);
	/** Set synchronously: two taps in the same tick must not save twice. */
	const submitting = useRef(false);
	const added = useRef(0);
	const addButton = useRef<HTMLButtonElement>(null);
	/** The person picked the contact, instead of leaving the one it opened with. */
	const contactPicked = useRef(false);
	const problem = useRef<HTMLDivElement>(null);
	const [failure, setFailure] = useState<Failure | null>(null);
	/** The save that was stopped; a new object each time, to show it again. */
	const [stopped, setStopped] = useState<{ form: HTMLFormElement } | null>(null);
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
		// The button pressed is gone with its block; "Adicionar" may be back only now.
		requestAnimationFrame(() => addButton.current?.focus());
	}

	// Shows what stopped the save: the wrong field or, with none marked, the
	// message. In an effect, because the message must already be on the page.
	useEffect(() => {
		if (!stopped) return;
		if (stopped.form.querySelector('[aria-invalid="true"]')) {
			return focusFirstInvalid(stopped.form);
		}
		problem.current?.focus({ preventScroll: true });
		problem.current?.scrollIntoView({ block: "center" });
	}, [stopped]);

	async function save(form: HTMLFormElement) {
		const registration = registrationOf(new FormData(form), blocks, contactKey);
		if (contactPicked.current && isContactBlank(registration.guardians)) {
			setFailure({ error: BLANK_CONTACT, conflict: false });
			return setStopped({ form });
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
		if (!result.ok) {
			setFailure({ error: result.message, conflict: result.code === "conflict" });
			return setStopped({ form });
		}
		if (result.value.status === "duplicate") {
			setDuplicates(result.value.matches);
			return setStopped({ form });
		}
		releaseGuard();
		// Fresh data first: the page must not open on what was cached.
		await router.invalidate();
		await navigate(page);
		toast.success("Paciente salvo.");
	}

	async function onSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (submitting.current) return;
		submitting.current = true;
		const form = event.currentTarget;
		setPending(true);
		setFailure(null);
		try {
			await save(form);
		} catch {
			setFailure({ error: "Não foi possível salvar. Tente de novo.", conflict: false });
			setStopped({ form });
		} finally {
			submitting.current = false;
			setPending(false);
		}
	}

	const saveLabel = duplicates.length > 0 ? "Salvar mesmo assim" : "Salvar";
	return (
		<form
			method="post"
			className="flex flex-col gap-6"
			onSubmit={onSubmit}
			onChange={() => setDirty(true)}
		>
			<PersonalFields patient={patient} onRename={() => setDuplicates([])} />
			{blocks.map((block) => (
				<GuardianFields
					key={block.key}
					block={block}
					contact={block.key === contactKey}
					onContact={() => {
						contactPicked.current = true;
						setContactKey(block.key);
					}}
					onRemove={() => removeGuardian(block.key)}
				/>
			))}
			{blocks.length < MAX_GUARDIANS ? (
				<div className="flex flex-wrap items-center gap-3">
					<Button
						ref={addButton}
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
			{duplicates.length > 0 || failure ? (
				<div ref={problem} tabIndex={-1} className="flex flex-col gap-4 outline-none">
					{duplicates.length > 0 ? (
						<HomonymWarning clinic={clinic} homonyms={duplicates} saveLabel="Salvar" />
					) : null}
					{failure ? (
						<div role="alert" className="flex flex-col items-start gap-2">
							<p className="text-sm break-words text-destructive">{failure.error}</p>
							{failure.conflict ? (
								<p className="text-sm">O que você digitou aqui será perdido.</p>
							) : null}
							{failure.conflict ? (
								// The route keys this form by the patient's version: it starts over.
								<Button
									type="button"
									size="sm"
									variant="outline"
									onClick={() => router.invalidate()}
								>
									Recarregar
								</Button>
							) : null}
						</div>
					) : null}
				</div>
			) : null}
			<div className="flex justify-end gap-2 border-t pt-4">
				<Button variant="outline" disabled={pending} asChild>
					<Link {...page}>Cancelar</Link>
				</Button>
				<Button type="submit" disabled={pending}>
					{pending ? "Salvando…" : saveLabel}
				</Button>
			</div>
		</form>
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
		<div className="grid gap-4 sm:grid-cols-6">
			<div className="sm:col-span-4">
				<FormField label="Nome" htmlFor="patient-name">
					<LimitedInput
						id="patient-name"
						name="name"
						defaultValue={patient.name}
						limit={TEXT_LIMITS.name}
						autoComplete="off"
						required
						// A different name needs a new duplicate check.
						onChange={onRename}
					/>
				</FormField>
			</div>
			<div className="sm:col-span-2">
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
			<div className="sm:col-span-2">
				<FormField label="Data de nascimento" htmlFor="patient-birth-date">
					<Input
						id="patient-birth-date"
						name="birthDate"
						type="date"
						defaultValue={patient.birthDate ?? ""}
					/>
				</FormField>
			</div>
			<div className="sm:col-span-2">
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
			<div className="sm:col-span-2">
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
			<div className="sm:col-span-4">{text("address", "Endereço")}</div>
			<div className="sm:col-span-2">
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
			<div className="sm:col-span-3">{text("district", "Bairro")}</div>
			<div className="sm:col-span-3">{text("city", "Cidade")}</div>
		</div>
	);
}
