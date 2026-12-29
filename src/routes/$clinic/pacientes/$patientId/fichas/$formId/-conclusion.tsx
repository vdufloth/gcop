import { CheckedInput } from "../../../../../../components/checked-input.tsx";
import { ChoiceChips } from "../../../../../../components/choice-chips.tsx";
import { FormField } from "../../../../../../components/form-field.tsx";
import { FormInput } from "../../../../../../components/form-input.tsx";
import { LimitedInput } from "../../../../../../components/limited-field.tsx";
import { OptionSelect } from "../../../../../../components/option-select.tsx";
import {
	type IsoDate,
	isIsoDate,
	isRecordDate,
} from "../../../../../../core/domain/dates.ts";
import {
	GUARDIAN_LABELS,
	GUARDIAN_RELATIONSHIPS,
} from "../../../../../../core/domain/guardian.ts";
import { counted, TEXT_LIMITS } from "../../../../../../core/domain/text.ts";
import { writtenCpf } from "../../../../../../lib/written.ts";
import type { DraftFields } from "./-draft-saver.ts";

const RELATIONSHIP_OPTIONS = GUARDIAN_RELATIONSHIPS.filter(
	(value) => value !== "unknown",
).map((value) => ({ value, label: GUARDIAN_LABELS[value] }));

export type RespondentFields = DraftFields["respondent"];

export const INVALID_FORM_DATE = "Data inválida: use uma data até hoje.";

/** Whether a form can have this date: a paper may be old, never of a day to come. */
export function isFormDate(date: string, today: IsoDate): boolean {
	return isIsoDate(date) && isRecordDate(date, today) && date <= today;
}

/** The last step: the date, who answered, and what is still missing. */
export function Conclusion({
	date,
	today,
	respondent,
	toReview,
	unansweredCount,
	onSection,
	onDate,
	onRespondent,
}: {
	date: IsoDate;
	today: IsoDate;
	respondent: RespondentFields;
	/** The sections not gone through yet. */
	toReview: { id: string; title: string }[];
	unansweredCount: number;
	/** Goes to one of them. */
	onSection: (id: string) => void;
	onDate: (date: string) => void;
	onRespondent: (changes: Partial<RespondentFields>) => void;
}) {
	const isDateRight = isFormDate(date, today);
	return (
		<div className="flex flex-col gap-5 py-5">
			<div className="grid gap-4 sm:grid-cols-2">
				<FormField label="Preenchida por" htmlFor="respondent-name">
					<LimitedInput
						id="respondent-name"
						defaultValue={respondent.name ?? ""}
						limit={TEXT_LIMITS.name}
						autoComplete="off"
						onChange={(event) => onRespondent({ name: event.target.value })}
					/>
				</FormField>
				<FormField label="Parentesco" htmlFor="respondent-relationship">
					<OptionSelect
						id="respondent-relationship"
						defaultValue={respondent.relationship ?? ""}
						emptyLabel="Escolha"
						options={RELATIONSHIP_OPTIONS}
						onChange={(event) =>
							onRespondent({
								relationship: event.target.value as RespondentFields["relationship"],
							})
						}
					/>
				</FormField>
				<FormField label="RG" htmlFor="respondent-rg">
					<LimitedInput
						id="respondent-rg"
						defaultValue={respondent.rg ?? ""}
						limit={TEXT_LIMITS.identityDocument}
						autoComplete="off"
						onChange={(event) => onRespondent({ rg: event.target.value })}
					/>
				</FormField>
				<FormField label="CPF" htmlFor="respondent-cpf">
					<CheckedInput
						id="respondent-cpf"
						inputMode="numeric"
						defaultValue={
							respondent.cpf ? (writtenCpf(respondent.cpf) ?? respondent.cpf) : ""
						}
						check={writtenCpf}
						message="CPF inválido."
						autoComplete="off"
						onChange={(event) => onRespondent({ cpf: event.target.value })}
					/>
				</FormField>
				<FormField
					label="Data da ficha"
					htmlFor="form-date"
					hint="Copiando de um papel antigo, use a data dele."
					error={isDateRight ? null : INVALID_FORM_DATE}
				>
					<FormInput
						id="form-date"
						type="date"
						max={today}
						required
						defaultValue={date}
						onChange={(event) => onDate(event.target.value)}
					/>
				</FormField>
			</div>
			<div className="flex flex-col gap-2 rounded-lg bg-muted p-4">
				<h3 className="font-medium">Antes de concluir</h3>
				{toReview.length > 0 ? (
					<ChoiceChips
						legend="Falta conferir (toque para ir até a seção):"
						choices={toReview.map(({ id, title }) => ({ value: id, label: title }))}
						onPick={onSection}
					/>
				) : null}
				<p>
					{toReview.length === 0 ? "Todas as seções foram conferidas. " : null}
					{unansweredCount === 0
						? "Nenhuma pergunta ficou sem resposta."
						: `${counted(unansweredCount, "pergunta ficou", "perguntas ficaram")} sem resposta e ${unansweredCount === 1 ? "sairá" : "sairão"} como “Não respondido”.`}
				</p>
				<p className="text-sm text-muted-foreground">
					Depois de concluída, a ficha não pode ser alterada. A assinatura é feita no
					papel impresso.
				</p>
			</div>
		</div>
	);
}
