import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { CategorySelect } from "../../../components/category-select.tsx";
import { EmptyState } from "../../../components/empty-state.tsx";
import { LoadMore } from "../../../components/load-more.tsx";
import { MonthPicker } from "../../../components/month-picker.tsx";
import { OptionSelect } from "../../../components/option-select.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { useProgressiveRows } from "../../../components/progressive-rows.ts";
import { StatCards } from "../../../components/stat-cards.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { useNewRequested } from "../../../components/use-form-shortcut.ts";
import { useSearchFilters } from "../../../components/use-search-filters.ts";
import { formatMonth, monthOf } from "../../../core/domain/dates.ts";
import type { ExpenseStatus } from "../../../core/domain/expense.ts";
import { formatBRL } from "../../../core/domain/money.ts";
import { counted } from "../../../core/domain/text.ts";
import { type ExpenseMonth, expenseTotals } from "../../../core/use-cases/expenses.ts";
import { clinicHead } from "../../../lib/page-title.ts";
import { getExpenses } from "../../../server/expenses.functions.ts";
import { useExpenseDialogs } from "./-expense-dialogs.tsx";
import { ExpenseRows } from "./-expense-rows.tsx";
import {
	EXPENSE_STATUS_LABELS,
	type ExpensesSearch,
	expensesSearch,
} from "./-expense-search.ts";

export const Route = createFileRoute("/$clinic/despesas/")({
	validateSearch: expensesSearch,
	loaderDeps: ({ search }) => ({ month: search.month, basis: search.basis }),
	loader: ({ params, deps }) =>
		getExpenses({ data: { clinicSlug: params.clinic, input: deps } }),
	head: ({ match }) => clinicHead("Despesas", match),
	component: Expenses,
});

const STATUS_OPTIONS = (Object.keys(EXPENSE_STATUS_LABELS) as ExpenseStatus[]).map(
	(value) => ({ value, label: EXPENSE_STATUS_LABELS[value] }),
);

/** The category of the URL, when the chart has it. */
function knownCategory(list: ExpenseMonth, id: string | undefined): string {
	if (!id) return "";
	const known = list.chart.some((group) =>
		group.categories.some((each) => each.id === id),
	);
	return known ? id : "";
}

function Expenses() {
	const list = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const search = Route.useSearch();
	const navigate = useNavigate();
	const { shown, show } = useSearchFilters<ExpensesSearch>(
		{ ...search, month: list.month },
		(next) =>
			navigate({
				to: "/$clinic/despesas",
				params: { clinic },
				search: next,
				replace: true,
			}),
	);
	const newRequested = useNewRequested();
	const dialogs = useExpenseDialogs({
		clinic,
		chart: list.chart,
		today: list.today,
		month: list.month,
		basis: list.basis,
		onSee: ({ month, basis }) =>
			void navigate({
				to: "/$clinic/despesas",
				params: { clinic },
				search: { month, basis: basis === "cash" ? basis : undefined },
			}),
		addRequested: newRequested,
		// Drops `?new=true`, so a reload does not open the dialog again.
		onClosed: () => {
			if (newRequested) show({ new: undefined });
		},
	});
	const category = knownCategory(list, shown.category);
	const status = shown.status ?? "";
	const expenses = list.expenses.filter(
		(expense) =>
			(category === "" || expense.categoryId === category) &&
			(status === "" || expense.status === status),
	);
	const narrowed = category !== "" || status !== "";
	const totals = narrowed ? expenseTotals(expenses) : list.totals;
	const rows = useProgressiveRows(expenses, [list.month, category, status].join("|"));

	return (
		<section className="flex flex-col gap-4">
			<PageHeader
				title="Despesas"
				description="O que a clínica paga: entra no Resumo mensal pelo mês do vencimento e no fluxo de caixa pelo dia do pagamento."
			>
				<Button size="sm" onClick={dialogs.add}>
					<Plus aria-hidden="true" />
					Nova despesa
				</Button>
			</PageHeader>
			<MonthPicker
				month={shown.month ?? list.month}
				currentMonth={monthOf(list.today)}
				onChange={(month) => show({ month })}
			/>
			{list.basis === "cash" ? (
				<p role="note" className="rounded-lg border border-dashed p-3 text-sm">
					<span className="font-medium">Como no fluxo de caixa:</span> despesas pagas em{" "}
					{formatMonth(list.month)}
					{monthOf(list.today) < list.month
						? " e as que vencem nele, ainda a pagar"
						: ""}
					, pelo dia do pagamento.{" "}
					<button
						type="button"
						className="underline underline-offset-4"
						onClick={() => show({ basis: undefined })}
					>
						Ver as que vencem no mês
					</button>
				</p>
			) : (
				<OverdueElsewhere clinic={clinic} list={list} />
			)}
			<div className="grid gap-2 sm:grid-cols-2">
				<CategorySelect
					aria-label="Filtrar por categoria"
					chart={list.chart}
					keep={category || null}
					emptyLabel="Todas as categorias"
					value={category}
					onChange={(event) =>
						show({ category: event.currentTarget.value || undefined })
					}
				/>
				<OptionSelect
					aria-label="Filtrar por situação"
					emptyLabel="Todas as situações"
					options={STATUS_OPTIONS}
					value={status}
					onChange={(event) =>
						show({ status: (event.currentTarget.value || undefined) as ExpenseStatus })
					}
				/>
			</div>
			<StatCards
				cards={[
					{ label: "Despesas", valueCents: totals.totalCents },
					{ label: "Pagas", valueCents: totals.paidCents },
					{ label: "A pagar", valueCents: totals.openCents },
				]}
			/>
			<p className="text-sm text-muted-foreground">
				{list.basis === "cash"
					? counted(totals.count, "despesa no caixa", "despesas no caixa")
					: counted(totals.count, "despesa vencendo", "despesas vencendo")}
				{narrowed ? " no filtro" : ` em ${formatMonth(list.month)}`}.
			</p>
			{expenses.length === 0 ? (
				<EmptyState
					title={
						narrowed ? "Nenhuma despesa com esses filtros." : "Nenhuma despesa no mês."
					}
				>
					{narrowed
						? null
						: "Cadastre aluguel, salários, contas e o que mais a clínica paga."}
				</EmptyState>
			) : (
				<ExpenseRows
					expenses={rows.visible}
					onPay={dialogs.pay}
					onEdit={dialogs.edit}
				/>
			)}
			{rows.hasMore ? (
				<LoadMore
					shownText={`Mostrando ${rows.shown} de ${counted(rows.total, "despesa", "despesas")}.`}
					onLoadMore={rows.showMore}
				/>
			) : null}
			{dialogs.dialogs}
		</section>
	);
}

/** Overdue expenses of other months, with a link to the oldest one. */
function OverdueElsewhere({ clinic, list }: { clinic: string; list: ExpenseMonth }) {
	const { count, totalCents, oldestMonth } = list.overdueElsewhere;
	if (count === 0 || oldestMonth === null) return null;
	return (
		<p role="note" className="rounded-lg border border-urgency-overdue p-3 text-sm">
			<span className="font-medium text-urgency-overdue">
				{counted(count, "despesa vencida", "despesas vencidas")}
			</span>{" "}
			em outros meses ({formatBRL(totalCents)}).{" "}
			<Link
				to="/$clinic/despesas"
				params={{ clinic }}
				search={{ month: oldestMonth, status: "overdue" }}
				className="underline underline-offset-4"
			>
				Ver a mais antiga, de {formatMonth(oldestMonth)}
			</Link>
		</p>
	);
}
