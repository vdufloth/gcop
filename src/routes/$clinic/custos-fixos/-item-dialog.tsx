import { useState } from "react";
import {
	FormDialog,
	type FormExit,
	failureOf,
	type SubmitOutcome,
} from "../../../components/form-dialog.tsx";
import { FormField } from "../../../components/form-field.tsx";
import { LimitedInput } from "../../../components/limited-field.tsx";
import { MoneyInput } from "../../../components/money-input.tsx";
import { MonthSelect } from "../../../components/month-select.tsx";
import { isYearMonth, type YearMonth, yearOf } from "../../../core/domain/dates.ts";
import { type Cents, formatBRL, readMoney } from "../../../core/domain/money.ts";
import { TEXT_LIMITS } from "../../../core/domain/text.ts";
import type {
	CreateFixedCostInput,
	FixedCostRow,
} from "../../../core/use-cases/fixed-costs.ts";
import { addFixedCost, saveFixedCost } from "../../../server/fixed-costs.functions.ts";
import { PastMonthsWarning, usePastConfirmation } from "./-past-confirmation.tsx";

/** A new item (with the id it will be created with) or the one being edited. */
export type CostTarget = { newId: string } | { item: FixedCostRow };

type Fields = Omit<CreateFixedCostInput, "id"> & {
	/** "A partir de": only sent when the form shows the field. */
	fromMonth?: string;
};

const CONFIRM_LABEL = "Salvar e mudar meses passados";

/**
 * The item fields as typed, or the message of what is wrong with them (shown
 * in the dialog, in Portuguese, instead of the browser's own bubble). An empty
 * standard amount means "no standard amount".
 *
 * Example: `readCostFields(form)` → `{ fields: { description: "Aluguel", ... } }`.
 */
export function readCostFields(form: FormData): { fields: Fields } | { error: string } {
	const text = (name: string) => String(form.get(name) ?? "").trim();
	const amount = text("defaultAmount");
	const defaultCents = amount === "" ? null : readMoney(amount);
	if (text("description") === "") return { error: "Informe a descrição." };
	if (amount !== "" && defaultCents === null) {
		return { error: "Valor padrão inválido." };
	}
	if (!isYearMonth(text("activeFrom"))) {
		return { error: "Informe o mês em que o custo começa a contar." };
	}
	return {
		fields: {
			description: text("description"),
			category: text("category"),
			defaultCents,
			activeFrom: text("activeFrom"),
			activeUntil: text("activeUntil"),
			fromMonth: text("fromMonth") || undefined,
		},
	};
}

/**
 * Creates or edits a fixed cost; editing also leads to "Encerrar" and
 * "Excluir", through the same "Descartar alterações?" question as closing.
 *
 * An item that already counted in past months keeps them: a new standard
 * amount asks from which month it counts, and whatever would still reach a
 * past month asks for a second, explicit save.
 */
export function CostItemDialog({
	clinic,
	target,
	currentMonth,
	categories,
	onClose,
	onSaved,
	onEnd,
	onDelete,
}: {
	clinic: string;
	target: CostTarget;
	currentMonth: YearMonth;
	categories: string[];
	onClose: () => void;
	onSaved: (message: string) => Promise<void>;
	onEnd: (item: FixedCostRow) => void;
	onDelete: (item: FixedCostRow) => void;
}) {
	const item = "item" in target ? target.item : null;
	const past = usePastConfirmation();

	async function save(fields: Fields) {
		if (!("item" in target)) {
			const input = { id: target.newId, ...fields };
			return addFixedCost({ data: { clinicSlug: clinic, input } });
		}
		const { id, version } = target.item;
		const input = { id, version, ...fields, confirmPastMonths: past.confirmed };
		return saveFixedCost({ data: { clinicSlug: clinic, input } });
	}

	async function submit(form: FormData): Promise<SubmitOutcome> {
		const read = readCostFields(form);
		if ("error" in read) return read;
		const result = await save(read.fields);
		if (!result.ok) return failureOf(result);
		if ("status" in result.value && past.needs(result.value)) return "stay";
		await onSaved(item ? "Custo fixo salvo." : "Custo fixo cadastrado.");
		return "done";
	}

	const exits: FormExit[] = item
		? [
				{
					label: item.activeUntil === null ? "Encerrar…" : "Encerrar antes…",
					onLeave: () => onEnd(item),
				},
				{ label: "Excluir…", onLeave: () => onDelete(item) },
			]
		: [];

	return (
		<FormDialog
			open
			onOpenChange={(next) => {
				if (!next) onClose();
			}}
			title={item ? "Editar custo fixo" : "Novo custo fixo"}
			submitLabel={past.asked ? CONFIRM_LABEL : "Salvar"}
			exits={exits}
			onSubmit={submit}
		>
			{/* Any change makes the question about past months stale. */}
			<div className="flex flex-col gap-4" onChange={past.reset}>
				<CostFields item={item} currentMonth={currentMonth} categories={categories} />
			</div>
			<PastMonthsWarning asked={past.asked} confirmLabel={CONFIRM_LABEL} />
		</FormDialog>
	);
}

function CostFields({
	item,
	currentMonth,
	categories,
}: {
	item: FixedCostRow | null;
	currentMonth: YearMonth;
	categories: string[];
}) {
	const [standard, setStandard] = useState<Cents | null>(item?.defaultCents ?? null);
	const changesHistory = item?.hasHistory === true && standard !== item.defaultCents;
	return (
		<>
			<FormField label="Descrição" htmlFor="cost-description">
				<LimitedInput
					id="cost-description"
					name="description"
					defaultValue={item?.description ?? ""}
					limit={TEXT_LIMITS.name}
					autoComplete="off"
					aria-required="true"
				/>
			</FormField>
			<CategoryField item={item} categories={categories} />
			<FormField
				label="Valor padrão por mês"
				htmlFor="cost-default"
				hint="Deixe vazio se o valor muda todo mês: aí só conta o que for digitado em cada mês."
			>
				<MoneyInput
					id="cost-default"
					name="defaultAmount"
					defaultCents={item?.defaultCents ?? null}
					onCentsChange={setStandard}
				/>
			</FormField>
			{item && changesHistory ? (
				<NewAmountFrom item={item} currentMonth={currentMonth} />
			) : null}
			<PeriodFields item={item} currentMonth={currentMonth} />
		</>
	);
}

function CategoryField({
	item,
	categories,
}: {
	item: FixedCostRow | null;
	categories: string[];
}) {
	return (
		<FormField
			label="Categoria"
			htmlFor="cost-category"
			hint="Opcional. Escreva uma nova ou escolha uma já usada."
		>
			<LimitedInput
				id="cost-category"
				name="category"
				list="cost-categories"
				defaultValue={item?.category ?? ""}
				limit={TEXT_LIMITS.category}
				autoComplete="off"
			/>
			<datalist id="cost-categories">
				{categories.map((category) => (
					<option key={category} value={category} />
				))}
			</datalist>
		</FormField>
	);
}

/** "A partir de": shown once the standard amount of an item with history changes. */
function NewAmountFrom({
	item,
	currentMonth,
}: {
	item: FixedCostRow;
	currentMonth: YearMonth;
}) {
	const before =
		item.defaultCents === null ? "sem valor padrão" : formatBRL(item.defaultCents);
	return (
		<FormField
			label="Novo valor vale a partir de"
			htmlFor="cost-from-month"
			hint={`Os meses anteriores continuam como estão (${before}). Na grade, o item passa a aparecer em duas linhas: uma até o mês anterior e outra com o novo valor.`}
		>
			<MonthSelect
				id="cost-from-month"
				label="Novo valor vale a partir de"
				name="fromMonth"
				defaultValue={currentMonth}
			/>
		</FormField>
	);
}

function PeriodFields({
	item,
	currentMonth,
}: {
	item: FixedCostRow | null;
	currentMonth: YearMonth;
}) {
	const from = item ? (item.activeFrom ?? "") : currentMonth;
	return (
		<>
			<div className="flex flex-col gap-4">
				<FormField label="Conta a partir de" htmlFor="cost-from">
					<MonthSelect
						id="cost-from"
						label="Conta a partir de"
						name="activeFrom"
						defaultValue={from}
						// An item imported without a first month starts empty; saving asks for one.
						optional={from === ""}
						fallbackYear={yearOf(currentMonth)}
					/>
				</FormField>
				<FormField label="Último mês (opcional)" htmlFor="cost-until">
					<MonthSelect
						id="cost-until"
						label="Último mês (opcional)"
						name="activeUntil"
						defaultValue={item?.activeUntil ?? ""}
						optional
						fallbackYear={yearOf(currentMonth)}
					/>
				</FormField>
			</div>
			<p className="text-xs text-muted-foreground">
				O valor padrão conta do primeiro ao último mês; sem último mês, continua
				contando. O custo não conta antes do primeiro mês.
			</p>
		</>
	);
}
