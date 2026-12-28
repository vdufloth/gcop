import { type ReactNode, useState } from "react";
import { ConfirmDialog } from "../../../components/confirm-dialog.tsx";
import {
	FormDialog,
	failureOf,
	type SubmitOutcome,
} from "../../../components/form-dialog.tsx";
import { FormField } from "../../../components/form-field.tsx";
import { clampMonth } from "../../../components/month-search.ts";
import { MonthSelect } from "../../../components/month-select.tsx";
import { useFormShortcut } from "../../../components/use-form-shortcut.ts";
import { useSaved } from "../../../components/use-saved.ts";
import {
	addMonths,
	formatDate,
	formatMonth,
	type IsoDate,
	type YearMonth,
} from "../../../core/domain/dates.ts";
import { newId } from "../../../core/domain/id.ts";
import { counted } from "../../../core/domain/text.ts";
import type { ChartGroup } from "../../../core/use-cases/expense-categories.ts";
import type { ExpenseView } from "../../../core/use-cases/expenses.ts";
import { finishExpenseSeries } from "../../../server/expense-series.functions.ts";
import {
	markExpenseUnpaid,
	removeExpense,
} from "../../../server/expenses.functions.ts";
import { ExpenseDialog } from "./-expense-dialog.tsx";
import { PayDialog } from "./-pay-dialog.tsx";

type Open =
	/** `id` is chosen when the dialog opens, so a repeated save creates one expense. */
	| { kind: "new"; id: string }
	| { kind: "edit" | "pay" | "unpay" | "end" | "delete"; expense: ExpenseView }
	| null;

export interface ExpenseDialogs {
	add: () => void;
	edit: (expense: ExpenseView) => void;
	pay: (expense: ExpenseView) => void;
	/** Render this once in the screen. */
	dialogs: ReactNode;
}

interface Shared {
	clinic: string;
	chart: ChartGroup[];
	today: IsoDate;
	/** The month shown: a new expense falls due on its first day, or today in it. */
	month: YearMonth;
	/** Opens the new expense dialog when it is, or becomes, true (`?new=true`). */
	addRequested?: boolean;
	onClosed?: () => void;
}

/**
 * State and wiring of the expense dialogs (new, edit, pay, undo payment, end
 * a recurring one, delete): which one is open, the toast and reloading the
 * screen after a change.
 *
 * Example: `const dialogs = useExpenseDialogs({ clinic, chart, today, month })`.
 */
export function useExpenseDialogs(shared: Shared): ExpenseDialogs {
	const saved = useSaved();
	const [open, setOpen] = useState<Open>(null);
	const add = () => setOpen({ kind: "new", id: newId() });
	useFormShortcut(shared.addRequested ?? false, add);
	const close = () => {
		setOpen(null);
		shared.onClosed?.();
	};
	return {
		add,
		edit: (expense) => setOpen({ kind: "edit", expense }),
		pay: (expense) => setOpen({ kind: "pay", expense }),
		dialogs: (
			<OpenDialog
				open={open}
				shared={shared}
				onClose={close}
				onSaved={saved}
				onExit={(kind, expense) => setOpen({ kind, expense })}
			/>
		),
	};
}

function newDueDate(month: YearMonth, today: IsoDate): IsoDate {
	return today.startsWith(month) ? today : `${month}-01`;
}

function OpenDialog({
	open,
	shared,
	onClose,
	onSaved,
	onExit,
}: {
	open: Open;
	shared: Shared;
	onClose: () => void;
	onSaved: (message: string) => Promise<void>;
	onExit: (kind: "end" | "delete" | "unpay", expense: ExpenseView) => void;
}) {
	if (open === null) return null;
	const { clinic, chart, today } = shared;
	const common = { clinic, onClose, onSaved };
	if (open.kind === "new" || open.kind === "edit") {
		const target =
			open.kind === "new"
				? { newId: open.id, dueDate: newDueDate(shared.month, today) }
				: { expense: open.expense };
		return (
			<ExpenseDialog
				key={
					open.kind === "new" ? open.id : `${open.expense.id}-${open.expense.version}`
				}
				{...common}
				target={target}
				chart={chart}
				today={today}
				onExit={onExit}
			/>
		);
	}
	if (open.kind === "pay")
		return <PayDialog {...common} expense={open.expense} today={today} />;
	if (open.kind === "end")
		return <EndSeriesDialog {...common} expense={open.expense} />;
	if (open.kind === "unpay") return <UnpayExpense {...common} expense={open.expense} />;
	return <DeleteExpense {...common} expense={open.expense} />;
}

interface DialogProps {
	clinic: string;
	expense: ExpenseView;
	onClose: () => void;
	onSaved: (message: string) => Promise<void>;
}

function closing(onClose: () => void) {
	return (next: boolean) => {
		if (!next) onClose();
	};
}

function UnpayExpense({ clinic, expense, onClose, onSaved }: DialogProps) {
	async function unpay(): Promise<SubmitOutcome> {
		const input = { id: expense.id, version: expense.version };
		const result = await markExpenseUnpaid({ data: { clinicSlug: clinic, input } });
		if (!result.ok) return failureOf(result);
		await onSaved("Pagamento desfeito.");
		return "done";
	}
	return (
		<ConfirmDialog
			open
			onOpenChange={closing(onClose)}
			title={`Desfazer o pagamento de “${expense.description}”?`}
			description={`Ela volta a ficar a pagar, e o pagamento de ${expense.paidDate ? formatDate(expense.paidDate) : ""} sai do fluxo de caixa.`}
			confirmLabel="Desfazer pagamento"
			pendingLabel="Desfazendo…"
			onConfirm={unpay}
		/>
	);
}

function DeleteExpense({ clinic, expense, onClose, onSaved }: DialogProps) {
	async function remove(): Promise<SubmitOutcome> {
		const result = await removeExpense({
			data: { clinicSlug: clinic, input: { id: expense.id } },
		});
		if (!result.ok) return failureOf(result);
		await onSaved("Despesa excluída.");
		return "done";
	}
	const notes = [
		expense.status === "paid"
			? "Ela já está paga: o fluxo de caixa do mês do pagamento muda."
			: null,
		expense.series
			? "Só este mês é excluído; os outros meses da recorrência ficam. Para parar de repetir, use “Encerrar recorrência”."
			: null,
	].filter(Boolean);
	return (
		<ConfirmDialog
			open
			onOpenChange={closing(onClose)}
			title={`Excluir “${expense.description}” de ${formatDate(expense.dueDate)}?`}
			description={notes.join(" ") || undefined}
			confirmLabel="Excluir"
			pendingLabel="Excluindo…"
			onConfirm={remove}
		/>
	);
}

/** Asks from which month on a recurring expense no longer happens. */
function EndSeriesDialog({ clinic, expense, onClose, onSaved }: DialogProps) {
	const series = expense.series;
	if (!series) return null;
	const min = addMonths(series.startMonth, 1);
	const max = series.endMonth ?? addMonths(min, 120);
	const start = clampMonth(expense.seriesMonth ?? min, { first: min, last: max });

	async function submit(form: FormData): Promise<SubmitOutcome> {
		const fromMonth = String(form.get("fromMonth") ?? "");
		if (fromMonth === "" || !series) return { error: "Escolha o mês." };
		const input = { id: series.id, version: series.version, fromMonth };
		const result = await finishExpenseSeries({ data: { clinicSlug: clinic, input } });
		if (!result.ok) return failureOf(result);
		const { deleted } = result.value;
		await onSaved(
			`Recorrência encerrada; ${counted(deleted, "despesa a pagar excluída", "despesas a pagar excluídas")}.`,
		);
		return "done";
	}

	return (
		<FormDialog
			open
			onOpenChange={closing(onClose)}
			title={`Encerrar “${expense.description}”`}
			description={`A partir do mês escolhido esta despesa deixa de se repetir: as ainda não pagas daquele mês em diante são excluídas; as pagas ficam. Começou em ${formatMonth(series.startMonth)}.`}
			submitLabel="Encerrar"
			pendingLabel="Encerrando…"
			onSubmit={submit}
		>
			<FormField label="Deixa de acontecer a partir de" htmlFor="end-from">
				<MonthSelect
					id="end-from"
					label="Deixa de acontecer a partir de"
					name="fromMonth"
					defaultValue={start}
					range={{ first: min, last: max }}
				/>
			</FormField>
		</FormDialog>
	);
}
