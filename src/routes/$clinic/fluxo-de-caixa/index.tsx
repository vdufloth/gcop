import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { PageHeader } from "../../../components/page-header.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { useEntryState } from "../../../components/use-entry-memory.ts";
import { useOneTap } from "../../../components/use-one-tap.ts";
import { useSearchFilters } from "../../../components/use-search-filters.ts";
import { WideOrStacked } from "../../../components/wide-table.tsx";
import { YearPicker } from "../../../components/year-picker.tsx";
import { formatMonth, type YearMonth, yearOf } from "../../../core/domain/dates.ts";
import { counted } from "../../../core/domain/text.ts";
import type { CashFlowYear } from "../../../core/use-cases/cash-flow.ts";
import { clinicHead } from "../../../lib/page-title.ts";
import { getCashFlowYear } from "../../../server/cash-flow.functions.ts";
import { extendExpenses } from "../../../server/expense-series.functions.ts";
import { CashFlowGrid } from "./-cash-flow-grid.tsx";
import { CashFlowMonth } from "./-cash-flow-month.tsx";
import { displayRows } from "./-cash-flow-rows.ts";
import {
	type CashFlowSearch,
	type CashFlowView,
	cashFlowSearch,
	isSameCashFlow,
	monthToShow,
	yearToLoad,
} from "./-cash-flow-search.ts";

export const Route = createFileRoute("/$clinic/fluxo-de-caixa/")({
	validateSearch: cashFlowSearch,
	loaderDeps: ({ search }) => ({ year: yearToLoad(search) }),
	loader: ({ params, deps }) =>
		getCashFlowYear({ data: { clinicSlug: params.clinic, input: deps } }),
	head: ({ match }) => clinicHead("Fluxo de caixa", match),
	staticData: { widePanel: true },
	component: CashFlow,
});

/** The month of the stacked view; while another year loads, one of the year on screen. */
function monthOnScreen(flow: CashFlowYear, shown: CashFlowSearch): YearMonth {
	const month = monthToShow(shown, flow.currentMonth);
	return flow.months.includes(month)
		? month
		: monthToShow({ year: flow.year }, flow.currentMonth);
}

const VIEWS: { value: CashFlowView; label: string }[] = [
	{ value: "groups", label: "Por grupo" },
	{ value: "all", label: "Geral" },
];

const NONE: ReadonlySet<string> = new Set();

function CashFlow() {
	const flow = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const search = Route.useSearch();
	const navigate = useNavigate();
	// Not in the address, where the ids would not fit: "back" finds them open.
	const [opened, setOpened] = useEntryState<ReadonlySet<string>>("opened", NONE);
	const { shown, show } = useSearchFilters<CashFlowSearch>(
		{ ...search, year: flow.year },
		(next, how) =>
			navigate({
				to: "/$clinic/fluxo-de-caixa",
				params: { clinic },
				search: next,
				...how,
			}),
		{
			steps: ["year", "month"],
			isSame: (one, other) => isSameCashFlow(one, other, flow.currentMonth),
		},
	);
	const view = shown.view ?? "groups";
	const rows = displayRows(flow, view, opened);
	const month = monthOnScreen(flow, shown);

	function toggle(key: string) {
		// In the general view every group is open: closing one goes back to "Por grupo".
		if (view === "all") {
			setOpened(
				new Set(
					[...flow.groups.map((group) => group.id), "inflows", "transfers"].filter(
						(each) => each !== key,
					),
				),
			);
			return show({ view: undefined });
		}
		const next = new Set(opened);
		if (next.has(key)) next.delete(key);
		else next.add(key);
		setOpened(next);
	}

	// In the URL, so coming back from a link opens the same month.
	function showMonth(next: YearMonth) {
		show({ year: undefined, month: next });
	}

	return (
		<section className="flex flex-col gap-4">
			<PageHeader
				title="Fluxo de caixa"
				description="O dinheiro que entrou e saiu em cada mês. O lucro do mês continua no Resumo mensal."
			/>
			<div className="flex flex-wrap items-center justify-between gap-3">
				<YearPicker
					year={shown.year ?? flow.year}
					currentYear={yearOf(flow.currentMonth)}
					onChange={(next) => show({ year: next, month: undefined })}
				/>
				<fieldset className="flex gap-1" aria-label="Mostrar">
					{VIEWS.map((option) => (
						<Button
							key={option.value}
							size="sm"
							variant={view === option.value ? "default" : "outline"}
							aria-pressed={view === option.value}
							onClick={() => show({ view: option.value === "all" ? "all" : undefined })}
						>
							{option.label}
						</Button>
					))}
				</fieldset>
			</div>
			<ExtendSeries clinic={clinic} until={flow.extendUntil} />
			<WideOrStacked
				stacked={
					<CashFlowMonth
						clinic={clinic}
						flow={flow}
						rows={rows}
						month={month}
						onMonthChange={showMonth}
						onToggle={toggle}
					/>
				}
				wide={
					<CashFlowGrid clinic={clinic} flow={flow} rows={rows} onToggle={toggle} />
				}
			/>
		</section>
	);
}

/** Recurring expenses that stop before the year shown: one button generates them. */
function ExtendSeries({ clinic, until }: { clinic: string; until: YearMonth | null }) {
	const save = useOneTap();
	const [busy, setBusy] = useState(false);
	if (until === null) return null;

	async function extend(until: YearMonth) {
		if (busy) return;
		setBusy(true);
		await save(
			() => extendExpenses({ data: { clinicSlug: clinic, input: { until } } }),
			({ created }) => `${counted(created, "despesa gerada", "despesas geradas")}.`,
		);
		setBusy(false);
	}

	return (
		<div
			role="note"
			className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed p-3 text-sm"
		>
			<p className="min-w-0 flex-1">
				Há despesas que se repetem todo mês ainda não geradas até {formatMonth(until)}:
				a previsão deste ano está incompleta.
			</p>
			<Button
				size="sm"
				variant="outline"
				// Not `disabled`: it would drop the focus, which is on it.
				aria-disabled={busy}
				className="aria-disabled:opacity-50"
				onClick={() => void extend(until)}
			>
				{busy ? "Gerando…" : `Gerar até ${formatMonth(until)}`}
			</Button>
		</div>
	);
}
