import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { EmptyState } from "../../../components/empty-state.tsx";
import { ExpectedRevenueList } from "../../../components/expected-revenue-list.tsx";
import { activeOption, ListFilters } from "../../../components/list-filters.tsx";
import { LoadMore } from "../../../components/load-more.tsx";
import { MonthPicker } from "../../../components/month-picker.tsx";
import { monthFromSearch } from "../../../components/month-search.ts";
import { NameFilter } from "../../../components/name-filter.tsx";
import { OptionSelect } from "../../../components/option-select.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { useProgressiveRows } from "../../../components/progressive-rows.ts";
import { useReceiptDialogs } from "../../../components/receipt-dialogs.tsx";
import { receiptWho, SOURCE_LABELS } from "../../../components/receipt-source.ts";
import { ReceiptRows } from "../../../components/receipt-table.tsx";
import { Section } from "../../../components/section.tsx";
import { StatCards } from "../../../components/stat-cards.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { useClinicOptions } from "../../../components/use-clinic.ts";
import { useEntryState } from "../../../components/use-entry-memory.ts";
import {
	newFromSearch,
	useNewRequested,
} from "../../../components/use-form-shortcut.ts";
import { useSearchFilters } from "../../../components/use-search-filters.ts";
import { monthOf } from "../../../core/domain/dates.ts";
import { formatBRL } from "../../../core/domain/money.ts";
import { compareNames, counted } from "../../../core/domain/text.ts";
import {
	type MethodTotal,
	nameMatches,
	receiptTotals,
	totalsByMethod,
} from "../../../core/domain/totals.ts";
import type { ReceiptSource } from "../../../core/ports/index.ts";
import { clinicHead } from "../../../lib/page-title.ts";
import { getExpectedRevenue } from "../../../server/other-revenues.functions.ts";
import { getReceipts } from "../../../server/receipts.functions.ts";

interface ReceiptsSearch {
	month?: string;
	/** Only what paid appointments, or only other revenue. */
	source?: ReceiptSource["of"];
	/** A payment method's id, or `NO_METHOD` for the receipts without one. */
	method?: string;
	/** Opens the "registrar recebimento" dialog (the home and the "+" of the bottom bar). */
	new?: boolean;
}

const SOURCE_OPTIONS = (Object.keys(SOURCE_LABELS) as ReceiptSource["of"][]).map(
	(value) => ({ value, label: SOURCE_LABELS[value] }),
);

/** `source` from the address; "entry" is what "appointment" was called in links saved before. */
function sourceFromSearch(value: unknown): ReceiptsSearch["source"] {
	const source = value === "entry" ? "appointment" : value;
	return SOURCE_OPTIONS.find((option) => option.value === source)?.value;
}

/** The value of the payment method filter for receipts without one. */
const NO_METHOD = "none";

/** `method` from the address; one the month does not have filters nothing. */
function methodFromSearch(value: unknown): string | undefined {
	return typeof value === "string" && /^[\w-]{1,64}$/.test(value) ? value : undefined;
}

export const Route = createFileRoute("/$clinic/recebimentos/")({
	validateSearch: (search: Record<string, unknown>): ReceiptsSearch => ({
		month: monthFromSearch(search),
		source: sourceFromSearch(search.source),
		method: methodFromSearch(search.method),
		new: newFromSearch(search),
	}),
	loaderDeps: ({ search }) => ({ month: search.month }),
	loader: async ({ params, deps }) => {
		const clinicSlug = params.clinic;
		const [list, expected] = await Promise.all([
			getReceipts({ data: { clinicSlug, input: deps } }),
			getExpectedRevenue({ data: { clinicSlug } }),
		]);
		return { list, expected };
	},
	head: ({ match }) => clinicHead("Recebimentos", match),
	component: Receipts,
});

function methodKey(paymentMethodId: string | null): string {
	return paymentMethodId ?? NO_METHOD;
}

function Receipts() {
	const { list, expected } = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const search = Route.useSearch();
	const options = useClinicOptions();
	const navigate = useNavigate();
	// Never in the address: only "back" finds it again.
	const [name, setName] = useEntryState("name", "");
	const { shown, show } = useSearchFilters<ReceiptsSearch>(
		{ month: list.month, source: search.source, method: search.method },
		(next, how) =>
			navigate({
				to: "/$clinic/recebimentos",
				params: { clinic },
				search: next,
				// The month and the filters are under "Outras receitas a receber", which
				// stays the same: the page stays too.
				resetScroll: false,
				...how,
			}),
		{ steps: ["month"] },
	);
	const newRequested = useNewRequested();
	const receiptDialogs = useReceiptDialogs(clinic, {
		addRequested: newRequested,
		// Drops `?new=true`, so a reload does not open the dialog again.
		onClosed: () => {
			if (newRequested) show({ new: undefined });
		},
		listed: {
			month: list.month,
			open: (month) => {
				// Nothing may hide what was just saved.
				setName("");
				void navigate({
					to: "/$clinic/recebimentos",
					params: { clinic },
					search: { month },
				});
			},
		},
	});

	const { source } = shown;
	const named = list.receipts.filter(
		(receipt) =>
			nameMatches(receiptWho(receipt.source), name) &&
			(source === undefined || receipt.source.of === source),
	);
	const byMethod = totalsByMethod(named);
	// A method that left the list (another month, another name) stops filtering.
	const methodOptions = [...byMethod].sort(byMethodName).map((row) => ({
		value: methodKey(row.paymentMethodId),
		label: methodLabel(row),
	}));
	const methodShown = methodOptions.some(({ value }) => value === shown.method)
		? (shown.method ?? "")
		: "";
	const receipts = named.filter(
		(receipt) =>
			methodShown === "" || methodKey(receipt.paymentMethodId) === methodShown,
	);
	const narrowed = name.trim() !== "" || methodShown !== "" || source !== undefined;
	const totals = narrowed ? receiptTotals(receipts) : list.totals;
	// Another month or filter starts the list again from its first rows.
	const rows = useProgressiveRows(
		receipts,
		[list.month, name.trim(), methodShown, source].join("|"),
	);

	return (
		<section className="flex flex-col gap-4">
			<PageHeader title="Recebimentos">
				<Button size="sm" onClick={() => receiptDialogs.add()}>
					<Plus aria-hidden="true" />
					Registrar recebimento
				</Button>
			</PageHeader>
			{expected.items.length > 0 ? (
				<Section
					title="Outras receitas a receber"
					note={`${formatBRL(expected.totalCents)}, de qualquer mês. Só entra nos números quando for recebido.`}
				>
					<ExpectedRevenueList
						items={expected.items}
						actions={receiptDialogs.revenues}
					/>
				</Section>
			) : null}
			<MonthPicker
				month={shown.month ?? list.month}
				currentMonth={monthOf(options.today)}
				onChange={(month) => show({ month })}
			/>
			<ListFilters
				columns={3}
				search={
					<NameFilter
						label="Filtrar por paciente ou pagador"
						value={name}
						onChange={setName}
					/>
				}
				active={[
					...activeOption("Origem", source, SOURCE_OPTIONS, () =>
						show({ source: undefined }),
					),
					...activeOption("Forma de pagamento", methodShown, methodOptions, () =>
						show({ method: undefined }),
					),
				]}
			>
				<OptionSelect
					aria-label="Filtrar por origem"
					value={source ?? ""}
					emptyLabel="Atendimentos e outras receitas"
					options={SOURCE_OPTIONS}
					onChange={(event) =>
						show({
							source: (event.currentTarget.value ||
								undefined) as ReceiptsSearch["source"],
						})
					}
				/>
				<OptionSelect
					aria-label="Filtrar por forma de pagamento"
					value={methodShown}
					emptyLabel="Todas as formas de pagamento"
					options={methodOptions}
					onChange={(event) => show({ method: event.currentTarget.value || undefined })}
				/>
			</ListFilters>
			<StatCards
				cards={[
					{ label: "Recebido", valueCents: totals.receivedCents },
					{ label: "Comissão", valueCents: totals.commissionCents },
				]}
			/>
			<p className="text-sm text-muted-foreground">
				{counted(totals.count, "recebimento", "recebimentos")}
				{narrowed ? " no filtro" : " no mês"}. O lucro, com imposto, material e
				despesas, está no{" "}
				<Link
					to="/$clinic/resumo/$month"
					params={{ clinic, month: list.month }}
					className="underline"
				>
					Resumo do mês
				</Link>
				.
			</p>
			<MethodTotals rows={byMethod} />
			{receipts.length === 0 ? (
				<EmptyState
					title={
						narrowed
							? "Nenhum recebimento com esses filtros."
							: "Nenhum recebimento no mês."
					}
				/>
			) : (
				<ReceiptRows
					clinic={clinic}
					receipts={rows.visible}
					label="Recebimentos"
					onEdit={receiptDialogs.edit}
					onDelete={receiptDialogs.remove}
				/>
			)}
			{rows.hasMore ? (
				<LoadMore
					shownText={`Mostrando ${rows.shown} de ${counted(rows.total, "recebimento", "recebimentos")}.`}
					onLoadMore={rows.showMore}
				/>
			) : null}
			{receiptDialogs.dialogs}
		</section>
	);
}

function methodLabel(row: MethodTotal): string {
	return row.paymentMethodName ?? "Forma não informada";
}

/** The order of the filter: by name, as every list to choose from, and no method last. */
function byMethodName(a: MethodTotal, b: MethodTotal): number {
	if (a.paymentMethodName === null) return 1;
	if (b.paymentMethodName === null) return -1;
	return compareNames(a.paymentMethodName, b.paymentMethodName);
}

/** What came in by each payment method, largest first. */
function MethodTotals({ rows }: { rows: MethodTotal[] }) {
	if (rows.length === 0) return null;
	return (
		<section aria-label="Por forma de pagamento">
			<h2 className="mb-2 text-sm font-medium">Por forma de pagamento</h2>
			<ul className="divide-y rounded-lg border text-sm">
				{rows.map((row) => (
					<li
						key={methodKey(row.paymentMethodId)}
						className="flex items-center justify-between gap-3 px-4 py-2"
					>
						<span className="min-w-0 break-words">
							{methodLabel(row)}{" "}
							<span className="text-muted-foreground">({row.count})</span>
						</span>
						<span className="shrink-0 font-medium tabular-nums">
							{formatBRL(row.receivedCents)}
						</span>
					</li>
				))}
			</ul>
		</section>
	);
}
