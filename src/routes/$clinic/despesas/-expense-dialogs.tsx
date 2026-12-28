import { type ReactNode, useState } from "react";
import { ConfirmDialog } from "../../../components/confirm-dialog.tsx";
import { failureOf, type SubmitOutcome } from "../../../components/form-dialog.tsx";
import { useFormShortcut } from "../../../components/use-form-shortcut.ts";
import { useSaved } from "../../../components/use-saved.ts";
import {
	formatDate,
	type IsoDate,
	type YearMonth,
} from "../../../core/domain/dates.ts";
import type { ExpenseDates } from "../../../core/domain/expense.ts";
import { newId } from "../../../core/domain/id.ts";
import { formatBRL } from "../../../core/domain/money.ts";
import type { ChartGroup } from "../../../core/use-cases/expense-categories.ts";
import type { ExpenseView } from "../../../core/use-cases/expenses.ts";
import {
	markExpenseUnpaid,
	removeExpense,
} from "../../../server/expenses.functions.ts";
import { EndSeriesDialog } from "./-end-series-dialog.tsx";
import { ExpenseDialog } from "./-expense-dialog.tsx";
import {
	type ExpensePlace,
	type ExpensesShown,
	expensePlace,
} from "./-expense-place.ts";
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
	/** How the month is listed (`ExpensesShown`). */
	basis: ExpensesShown["basis"];
	/** Opens the screen where a saved expense is ("Ver o mês"). */
	onSee: (place: ExpensePlace) => void;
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
	const reload = useSaved();
	/**
	 * `dates`: of the expense just saved, which may have left the screen. `joint`:
	 * what goes before its month, when the message is not about the expense.
	 */
	async function saved(message: string, dates: ExpenseDates[] = [], joint?: string) {
		const place = expensePlace(dates, shared);
		const see = () => (place ? shared.onSee(place) : undefined);
		await reload(
			message,
			place ? { ...place, joint: joint ?? place.joint, open: see } : undefined,
		);
	}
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
	onSaved: (message: string, dates?: ExpenseDates[], joint?: string) => Promise<void>;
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
				shown={shared}
				onExit={onExit}
			/>
		);
	}
	if (open.kind === "pay")
		return <PayDialog {...common} expense={open.expense} today={today} />;
	if (open.kind === "end") {
		const { series } = open.expense;
		if (!series) return null;
		return <EndSeriesDialog {...common} expense={open.expense} series={series} />;
	}
	if (open.kind === "unpay") return <UnpayExpense {...common} expense={open.expense} />;
	return <DeleteExpense {...common} expense={open.expense} />;
}

interface DialogProps {
	clinic: string;
	expense: ExpenseView;
	onClose: () => void;
	onSaved: (message: string, dates?: ExpenseDates[], joint?: string) => Promise<void>;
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
		await onSaved(
			"Pagamento desfeito.",
			[{ ...expense, paidDate: null }],
			"; a despesa vence em",
		);
		return "done";
	}
	return (
		<ConfirmDialog
			open
			onOpenChange={closing(onClose)}
			title={`Desfazer o pagamento de “${expense.description}”?`}
			description={`Ela volta a ficar a pagar, e o pagamento de ${expense.paidDate ? formatDate(expense.paidDate) : ""} sai do fluxo de caixa. O valor continua ${formatBRL(expense.amountCents)}; para mudar, edite a despesa.`}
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
		`${formatBRL(expense.amountCents)}. A exclusão não pode ser desfeita.`,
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
			destructive
			title={`Excluir “${expense.description}” de ${formatDate(expense.dueDate)}?`}
			description={notes.join(" ")}
			confirmLabel="Excluir"
			pendingLabel="Excluindo…"
			onConfirm={remove}
		/>
	);
}
