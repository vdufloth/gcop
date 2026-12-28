import { useState } from "react";
import { CategorySelect } from "../../../components/category-select.tsx";
import {
	FormDialog,
	type FormExit,
	failureOf,
	type SubmitOutcome,
} from "../../../components/form-dialog.tsx";
import { FormField } from "../../../components/form-field.tsx";
import { FormInput } from "../../../components/form-input.tsx";
import { LimitedInput, LimitedTextarea } from "../../../components/limited-field.tsx";
import { MoneyInput } from "../../../components/money-input.tsx";
import { monthsAround } from "../../../components/month-search.ts";
import { MonthSelect } from "../../../components/month-select.tsx";
import {
	formatMonth,
	type IsoDate,
	isIsoDate,
	isKnownMonth,
	monthOf,
	yearOf,
} from "../../../core/domain/dates.ts";
import type { ExpenseDates } from "../../../core/domain/expense.ts";
import { TEXT_LIMITS } from "../../../core/domain/text.ts";
import type { ChartGroup } from "../../../core/use-cases/expense-categories.ts";
import type { ExpenseView } from "../../../core/use-cases/expenses.ts";
import {
	addExpenseSeries,
	saveExpenseSeries,
} from "../../../server/expense-series.functions.ts";
import { addExpense, saveExpense } from "../../../server/expenses.functions.ts";
import {
	dayOf,
	type EditScope,
	EXPENSE_FIELD_IDS,
	type NewExpenseFields,
	readExpenseFields,
	seriesDueDay,
} from "./-expense-fields.ts";
import { type ExpensesShown, newExpenseDates } from "./-expense-place.ts";

/** A new expense (with the id it will be created with) or the one being edited. */
export type ExpenseTarget =
	{ newId: string; dueDate: IsoDate } | { expense: ExpenseView };

interface Props {
	clinic: string;
	target: ExpenseTarget;
	chart: ChartGroup[];
	shown: ExpensesShown;
	onClose: () => void;
	/** With the dates of what was saved, to say where it is. */
	onSaved: (message: string, dates: ExpenseDates[]) => Promise<void>;
	onExit: (kind: "end" | "delete" | "unpay", expense: ExpenseView) => void;
}

async function create(clinic: string, id: string, fields: NewExpenseFields) {
	const { repeats, endMonth, paidDate, ...common } = fields;
	if (!repeats) {
		return addExpense({
			data: { clinicSlug: clinic, input: { id, ...common, paidDate } },
		});
	}
	const { dueDate, ...rest } = common;
	const input = {
		id,
		...rest,
		dueDay: dayOf(dueDate),
		startMonth: monthOf(dueDate),
		endMonth,
		firstPaidDate: paidDate,
	};
	return addExpenseSeries({ data: { clinicSlug: clinic, input } });
}

async function edit(
	clinic: string,
	expense: ExpenseView,
	fields: NewExpenseFields,
	scope: EditScope,
) {
	const { repeats: _r, endMonth: _e, paidDate: _p, ...common } = fields;
	if (scope === "following" && expense.series && expense.seriesMonth) {
		const { dueDate, ...rest } = common;
		const input = {
			...rest,
			id: expense.series.id,
			version: expense.series.version,
			dueDay: seriesDueDay(expense, dueDate),
			fromMonth: expense.seriesMonth,
		};
		return saveExpenseSeries({ data: { clinicSlug: clinic, input } });
	}
	const input = { ...common, id: expense.id, version: expense.version };
	return saveExpense({ data: { clinicSlug: clinic, input } });
}

function exitsOf(expense: ExpenseView | null, onExit: Props["onExit"]): FormExit[] {
	if (!expense) return [];
	const exits: FormExit[] = [];
	if (expense.status === "paid") {
		exits.push({
			label: "Desfazer pagamento…",
			onLeave: () => onExit("unpay", expense),
		});
	}
	if (expense.series) {
		exits.push({
			label: "Encerrar recorrência…",
			onLeave: () => onExit("end", expense),
		});
	}
	exits.push({ label: "Excluir…", onLeave: () => onExit("delete", expense) });
	return exits;
}

/**
 * Creates an expense (once, or repeating every month) or edits one. A
 * recurring one asks whether the change is for this month only or for this
 * and the following unpaid ones.
 */
export function ExpenseDialog({
	clinic,
	target,
	chart,
	shown,
	onClose,
	onSaved,
	onExit,
}: Props) {
	const expense = "expense" in target ? target.expense : null;
	const { today } = shown;
	const [scope, setScope] = useState<EditScope>("this");
	const firstDueDate = "newId" in target ? target.dueDate : target.expense.dueDate;
	const [dueDate, setDueDate] = useState(firstDueDate);

	async function submit(form: FormData): Promise<SubmitOutcome> {
		const read = readExpenseFields(form, { isNew: expense === null });
		if ("problems" in read) return { fields: read.problems };
		const result =
			"expense" in target
				? await edit(clinic, target.expense, read.fields, scope)
				: await create(clinic, target.newId, read.fields);
		if (!result.ok) return failureOf(result, EXPENSE_FIELD_IDS);
		if (expense) {
			const { dueDate } = read.fields;
			// "Este e os seguintes" changes the day only: it stays in its month.
			const dates = scope === "following" ? expense : { ...expense, dueDate };
			await onSaved("Despesa salva.", [dates]);
		} else await onSaved("Despesa cadastrada.", newExpenseDates(read.fields, shown));
		return "done";
	}

	return (
		<FormDialog
			open
			onOpenChange={(next) => {
				if (!next) onClose();
			}}
			title={expense ? "Editar despesa" : "Nova despesa"}
			exits={exitsOf(expense, onExit)}
			check={(form) => {
				const read = readExpenseFields(form, { isNew: expense === null });
				return "problems" in read ? read.problems : {};
			}}
			onSubmit={submit}
		>
			{expense?.series ? (
				<ScopeChoice scope={scope} onChange={setScope} expense={expense} />
			) : null}
			<CommonFields
				expense={expense}
				chart={chart}
				dueDate={firstDueDate}
				onDueDate={setDueDate}
				scope={scope}
			/>
			{expense ? null : <NewOnlyFields today={today} dueDate={dueDate} />}
		</FormDialog>
	);
}

/** "março de 2027" → "Março de 2027", to start an option. */
function capitalized(text: string): string {
	return text.charAt(0).toUpperCase() + text.slice(1);
}

function ScopeChoice({
	scope,
	onChange,
	expense,
}: {
	scope: EditScope;
	onChange: (scope: EditScope) => void;
	expense: ExpenseView;
}) {
	const month = expense.seriesMonth ? formatMonth(expense.seriesMonth) : "";
	return (
		<fieldset className="flex shrink-0 flex-col gap-2 rounded-lg border p-3 text-sm">
			<legend className="px-1 font-medium">
				Esta despesa repete todo mês. Alterar:
			</legend>
			<label className="flex min-h-8 items-center gap-2">
				<input
					type="radio"
					name="scope"
					checked={scope === "this"}
					onChange={() => onChange("this")}
					className="size-4"
				/>
				Só {month}
			</label>
			<label className="flex min-h-8 items-center gap-2">
				<input
					type="radio"
					name="scope"
					checked={scope === "following"}
					onChange={() => onChange("following")}
					className="size-4"
				/>
				{capitalized(month)} e os meses seguintes ainda não pagos
			</label>
		</fieldset>
	);
}

function CommonFields({
	expense,
	chart,
	dueDate,
	onDueDate,
	scope,
}: {
	expense: ExpenseView | null;
	chart: ChartGroup[];
	dueDate: IsoDate;
	/** Told what is typed, valid or not. */
	onDueDate: (typed: string) => void;
	scope: EditScope;
}) {
	return (
		<>
			<FormField label="Descrição" htmlFor="expense-description">
				<LimitedInput
					id="expense-description"
					name="description"
					defaultValue={expense?.description ?? ""}
					limit={TEXT_LIMITS.name}
					autoComplete="off"
					aria-required="true"
				/>
			</FormField>
			<FormField label="Categoria" htmlFor="expense-category">
				<CategorySelect
					id="expense-category"
					name="categoryId"
					chart={chart}
					keep={expense?.categoryId}
					emptyLabel="Escolha a categoria"
					defaultValue={expense?.categoryId ?? ""}
					aria-required="true"
				/>
			</FormField>
			<FormField label="Valor" htmlFor="expense-amount">
				<MoneyInput
					id="expense-amount"
					name="amount"
					defaultCents={expense?.amountCents ?? null}
					aria-required="true"
				/>
			</FormField>
			<FormField
				label="Vencimento"
				htmlFor="expense-due"
				hint={
					scope === "following"
						? "O dia vale para os meses seguintes (no mês mais curto, o último dia)."
						: undefined
				}
			>
				<FormInput
					id="expense-due"
					name="dueDate"
					type="date"
					defaultValue={dueDate}
					onChange={(event) => onDueDate(event.currentTarget.value)}
					required
					data-missing="Informe o vencimento."
				/>
			</FormField>
			<FormField label="Observações" htmlFor="expense-notes">
				<LimitedTextarea
					id="expense-notes"
					name="notes"
					defaultValue={expense?.notes ?? ""}
					limit={TEXT_LIMITS.text}
				/>
			</FormField>
		</>
	);
}

/** "Repete todo mês" (with an optional last month) and "Já está paga". */
function NewOnlyFields({ today, dueDate }: { today: IsoDate; dueDate: string }) {
	const [repeats, setRepeats] = useState(false);
	const [paid, setPaid] = useState(false);
	const currentMonth = monthOf(today);
	// Typing a year goes through others ("0202"): only a month the app knows counts.
	const typedMonth = isIsoDate(dueDate) ? monthOf(dueDate) : "";
	const dueMonth = isKnownMonth(typedMonth) ? typedMonth : currentMonth;
	return (
		<>
			<label className="flex min-h-10 shrink-0 items-start gap-3 text-sm">
				<input
					type="checkbox"
					name="repeats"
					checked={repeats}
					onChange={(event) => setRepeats(event.currentTarget.checked)}
					className="mt-0.5 size-5 shrink-0"
				/>
				<span>
					Repete todo mês
					<span className="block text-muted-foreground">
						Cria uma despesa por mês, no mesmo dia, até dezembro do ano que vem ou até o
						último mês, se vier antes. Depois disso, use “Gerar até” no fluxo de caixa
						ou no Resumo.
					</span>
				</span>
			</label>
			{repeats ? (
				<FormField label="Último mês (opcional)" htmlFor="expense-end">
					<MonthSelect
						id="expense-end"
						label="Último mês"
						name="endMonth"
						optional
						range={monthsAround(currentMonth, dueMonth)}
						fallbackYear={yearOf(currentMonth)}
					/>
				</FormField>
			) : null}
			<label className="flex min-h-10 shrink-0 items-center gap-3 text-sm">
				<input
					type="checkbox"
					name="paid"
					checked={paid}
					onChange={(event) => setPaid(event.currentTarget.checked)}
					className="size-5 shrink-0"
				/>
				{repeats ? "A primeira já está paga" : "Já está paga"}
			</label>
			{paid ? (
				<FormField label="Pago em" htmlFor="expense-paid">
					<FormInput
						id="expense-paid"
						name="paidDate"
						type="date"
						defaultValue={today}
						max={today}
						required
						data-missing="Informe a data do pagamento."
					/>
				</FormField>
			) : null}
		</>
	);
}
