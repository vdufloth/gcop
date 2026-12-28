import { Check, Pencil, Repeat } from "lucide-react";
import {
	NUMERIC_CELL,
	RecordHead,
	RecordTable,
	TEXT_CELL,
} from "../../../components/record-table.tsx";
import { Badge } from "../../../components/ui/badge.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { TableCell, TableRow } from "../../../components/ui/table.tsx";
import { WideOrStacked } from "../../../components/wide-table.tsx";
import { formatDate } from "../../../core/domain/dates.ts";
import type { ExpenseStatus } from "../../../core/domain/expense.ts";
import { formatBRL } from "../../../core/domain/money.ts";
import type { ExpenseView } from "../../../core/use-cases/expenses.ts";
import { EXPENSE_STATUS_LABELS } from "./-expense-search.ts";

const STATUS_LOOK: Record<
	ExpenseStatus,
	{ variant: "ghost" | "outline"; colors: string }
> = {
	paid: { variant: "ghost", colors: "bg-status-paid text-status-paid-foreground" },
	due: { variant: "ghost", colors: "bg-status-open text-status-open-foreground" },
	overdue: {
		variant: "outline",
		colors: "border-urgency-overdue text-urgency-overdue",
	},
};

/** Paga, A pagar or Vencida. */
export function ExpenseStatusBadge({ status }: { status: ExpenseStatus }) {
	const { variant, colors } = STATUS_LOOK[status];
	return (
		<Badge variant={variant} className={colors}>
			{EXPENSE_STATUS_LABELS[status]}
		</Badge>
	);
}

/** Marks an expense of a group that the Resumo's profit leaves out. */
function CashOnlyBadge({ expense }: { expense: ExpenseView }) {
	if (expense.groupKind !== "cash_only") return null;
	return <Badge variant="outline">Só no caixa</Badge>;
}

interface RowsProps {
	expenses: ExpenseView[];
	onPay: (expense: ExpenseView) => void;
	onEdit: (expense: ExpenseView) => void;
}

function paidText(expense: ExpenseView): string {
	return expense.paidDate === null ? "—" : formatDate(expense.paidDate);
}

/** The description, a mark for recurring ones and the notes in grey under it. */
function Description({ expense }: { expense: ExpenseView }) {
	return (
		<>
			<span className="block font-medium">
				{expense.description}
				{expense.series ? (
					<Repeat
						aria-label="repete todo mês"
						role="img"
						className="ml-1 inline size-3.5 text-muted-foreground"
					/>
				) : null}
			</span>
			{expense.notes ? (
				<span
					className="line-clamp-2 text-xs text-muted-foreground"
					title={expense.notes}
				>
					{expense.notes}
				</span>
			) : null}
		</>
	);
}

function Buttons({ expense, onPay, onEdit }: RowsProps & { expense: ExpenseView }) {
	return (
		<span className="flex justify-end gap-1">
			{expense.status === "paid" ? null : (
				<Button variant="outline" size="sm" onClick={() => onPay(expense)}>
					<Check aria-hidden="true" />
					Pagar
					<span className="sr-only"> {expense.description}</span>
				</Button>
			)}
			<Button
				variant="ghost"
				size="icon"
				onClick={() => onEdit(expense)}
				aria-label={`Editar ${expense.description}`}
			>
				<Pencil aria-hidden="true" />
			</Button>
		</span>
	);
}

function ExpenseTable(props: RowsProps) {
	return (
		<RecordTable
			label="Despesas"
			head={
				<>
					<RecordHead>Vencimento</RecordHead>
					<RecordHead>Descrição</RecordHead>
					<RecordHead>Categoria</RecordHead>
					<RecordHead>Situação</RecordHead>
					<RecordHead>Pago em</RecordHead>
					<RecordHead numeric>Valor</RecordHead>
					<RecordHead>
						<span className="sr-only">Ações</span>
					</RecordHead>
				</>
			}
		>
			{props.expenses.map((expense) => (
				<TableRow key={expense.id}>
					<TableCell className="tabular-nums">{formatDate(expense.dueDate)}</TableCell>
					<TableCell className={TEXT_CELL}>
						<Description expense={expense} />
					</TableCell>
					<TableCell className={TEXT_CELL}>
						{expense.categoryName}
						<span className="block text-xs text-muted-foreground">
							{expense.groupName}
						</span>
						<CashOnlyBadge expense={expense} />
					</TableCell>
					<TableCell>
						<ExpenseStatusBadge status={expense.status} />
					</TableCell>
					<TableCell className="tabular-nums">{paidText(expense)}</TableCell>
					<TableCell className={`${NUMERIC_CELL} font-medium`}>
						{formatBRL(expense.amountCents)}
					</TableCell>
					<TableCell className="py-0">
						<Buttons {...props} expense={expense} />
					</TableCell>
				</TableRow>
			))}
		</RecordTable>
	);
}

function ExpenseList(props: RowsProps) {
	return (
		<ul aria-label="Despesas" className="divide-y rounded-lg border bg-card">
			{props.expenses.map((expense) => (
				<li key={expense.id} className="flex flex-col gap-1 px-4 py-3">
					<div className="flex items-start justify-between gap-3">
						<div className="min-w-0 break-words">
							<Description expense={expense} />
							<span className="block text-xs text-muted-foreground">
								{expense.categoryName} · vence {formatDate(expense.dueDate)}
								{expense.paidDate ? ` · pago em ${formatDate(expense.paidDate)}` : ""}
							</span>
						</div>
						<span className="shrink-0 font-medium tabular-nums">
							{formatBRL(expense.amountCents)}
						</span>
					</div>
					<div className="flex items-center justify-between gap-2">
						<span className="flex flex-wrap gap-1">
							<ExpenseStatusBadge status={expense.status} />
							<CashOnlyBadge expense={expense} />
						</span>
						<Buttons {...props} expense={expense} />
					</div>
				</li>
			))}
		</ul>
	);
}

/**
 * The expenses of the month: cards on phones and tablets, a table from `lg` on.
 *
 * Example: `<ExpenseRows expenses={rows.visible} onPay={dialogs.pay} onEdit={dialogs.edit} />`.
 */
export function ExpenseRows(props: RowsProps) {
	return (
		<WideOrStacked
			breakpoint="lg"
			wide={<ExpenseTable {...props} />}
			stacked={<ExpenseList {...props} />}
		/>
	);
}
