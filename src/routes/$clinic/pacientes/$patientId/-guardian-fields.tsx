import { Trash2 } from "lucide-react";
import { useState } from "react";
import { CheckedInput } from "../../../../components/checked-input.tsx";
import { FormField } from "../../../../components/form-field.tsx";
import { LimitedInput } from "../../../../components/limited-field.tsx";
import { OptionSelect } from "../../../../components/option-select.tsx";
import { Button } from "../../../../components/ui/button.tsx";
import { formatCpf } from "../../../../core/domain/cpf.ts";
import {
	GUARDIAN_LABELS,
	GUARDIAN_RELATIONSHIPS,
} from "../../../../core/domain/guardian.ts";
import { formatPhone } from "../../../../core/domain/phone.ts";
import { TEXT_LIMITS } from "../../../../core/domain/text.ts";
import { writtenCpf, writtenEmail, writtenPhone } from "../../../../lib/written.ts";
import { type GuardianBlock, guardianFieldId } from "./-registration-draft.ts";

const RELATIONSHIP_OPTIONS = GUARDIAN_RELATIONSHIPS.map((value) => ({
	value,
	label: value === "unknown" ? "Não informado" : GUARDIAN_LABELS[value],
}));

/**
 * The fields of one guardian. The mother's and the father's blocks are fixed;
 * any other says who the person is and can be taken out.
 */
export function GuardianFields({
	block,
	title,
	contact,
	onContact,
	onRemove,
}: {
	block: GuardianBlock;
	/** "Mãe", "Outro responsável 2" (`blockTitles`). */
	title: string;
	contact: boolean;
	onContact: () => void;
	onRemove: () => void;
}) {
	const { key, relationship, fixed, added, guardian } = block;
	const [hasPhone, setHasPhone] = useState(Boolean(guardian?.phone));
	const id = (field: string) => guardianFieldId(key, field);
	const text = (field: "name" | "profession" | "workplace", label: string) => (
		<FormField label={label} htmlFor={id(field)}>
			<LimitedInput
				id={id(field)}
				name={`${key}.${field}`}
				defaultValue={guardian?.[field] ?? ""}
				limit={TEXT_LIMITS.name}
				autoComplete="off"
			/>
		</FormField>
	);
	return (
		<fieldset className="flex min-w-0 flex-col gap-4 rounded-lg border p-4">
			<legend className="px-1 font-heading font-medium">{title}</legend>
			<label className="flex min-h-11 items-center gap-3 self-start text-sm">
				<input
					type="radio"
					name="contact"
					checked={contact}
					onChange={onContact}
					className="size-5 shrink-0 accent-primary"
				/>
				Contato da clínica (recebe o WhatsApp)
			</label>
			<div className="grid gap-4 sm:grid-cols-2">
				{fixed ? null : (
					<FormField
						label="Parentesco"
						htmlFor={id("relationship")}
						hint={
							relationship === "unknown"
								? "Ainda não informado: escolha quem é esta pessoa."
								: undefined
						}
					>
						<OptionSelect
							id={id("relationship")}
							name={`${key}.relationship`}
							defaultValue={relationship}
							autoFocus={added}
							options={RELATIONSHIP_OPTIONS}
						/>
					</FormField>
				)}
				{text("name", "Nome")}
				{text("profession", "Profissão")}
				{text("workplace", "Local de trabalho")}
				<FormField label="CPF" htmlFor={id("cpf")}>
					<CheckedInput
						id={id("cpf")}
						name={`${key}.cpf`}
						inputMode="numeric"
						defaultValue={guardian?.cpf ? formatCpf(guardian.cpf) : ""}
						check={writtenCpf}
						message="CPF inválido."
						autoComplete="off"
					/>
				</FormField>
				<FormField
					label="Celular"
					htmlFor={id("phone")}
					hint={
						contact && !hasPhone
							? "Sem celular não há como enviar WhatsApp."
							: undefined
					}
				>
					<CheckedInput
						id={id("phone")}
						name={`${key}.phone`}
						type="tel"
						inputMode="tel"
						defaultValue={guardian?.phone ? formatPhone(guardian.phone) : ""}
						check={writtenPhone}
						message="Informe o DDD e o número."
						autoComplete="off"
						onChange={(event) => setHasPhone(event.target.value.trim() !== "")}
					/>
				</FormField>
				<FormField label="E-mail" htmlFor={id("email")}>
					<CheckedInput
						id={id("email")}
						name={`${key}.email`}
						// Not type="email": the browser's own message would stop the save.
						inputMode="email"
						autoCapitalize="none"
						defaultValue={guardian?.email ?? ""}
						check={writtenEmail}
						message="E-mail inválido."
						autoComplete="off"
					/>
				</FormField>
				{fixed ? null : (
					<Button
						type="button"
						size="sm"
						variant="outline"
						aria-label={`Remover ${title.toLowerCase()}`}
						onClick={onRemove}
						className="self-end justify-self-end"
					>
						<Trash2 aria-hidden="true" />
						Remover
					</Button>
				)}
			</div>
		</fieldset>
	);
}
