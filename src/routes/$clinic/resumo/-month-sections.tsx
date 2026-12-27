import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { SOURCE_LABELS } from "../../../components/receipt-source.ts";
import { Section } from "../../../components/section.tsx";
import { InactiveBadge } from "../../../components/status-badge.tsx";
import type { YearMonth } from "../../../core/domain/dates.ts";
import { type Cents, formatBRL } from "../../../core/domain/money.ts";
import type { MonthlySummary } from "../../../core/domain/summary.ts";
import { counted } from "../../../core/domain/text.ts";
import type { MonthStatement } from "../../../core/use-cases/summaries.ts";

const linkStyle = "underline underline-offset-4";

function Amount({ cents, strong = false }: { cents: Cents; strong?: boolean }) {
	const tone = cents < 0 ? "text-destructive" : "";
	const weight = strong ? "font-semibold" : "font-medium";
	return (
		<span className={`shrink-0 whitespace-nowrap tabular-nums ${weight} ${tone}`}>
			{formatBRL(cents)}
		</span>
	);
}

/** A label on the left and an amount on the right, in a bordered list. */
function Line({
	label,
	note,
	cents,
	strong = false,
}: {
	label: ReactNode;
	note?: ReactNode;
	cents: Cents;
	strong?: boolean;
}) {
	return (
		<li className="flex items-baseline justify-between gap-3 px-4 py-2">
			<span className={`min-w-0 break-words ${strong ? "font-semibold" : ""}`}>
				{label}
				{note ? (
					<span className="block text-xs font-normal text-muted-foreground">
						{note}
					</span>
				) : null}
			</span>
			<Amount cents={cents} strong={strong} />
		</li>
	);
}

function Lines({ children }: { children: ReactNode }) {
	return <ul className="divide-y rounded-lg border text-sm">{children}</ul>;
}

/**
 * The month's result from what was received down to net profit: each line is
 * a column of the yearly table. A deduction says so once, in its label
 * ("(−) Imposto"), and shows the amount as it is.
 */
export function ResultLines({ summary }: { summary: MonthlySummary }) {
	return (
		<Section title="Resultado do mês">
			<Lines>
				<Line
					label="Recebido"
					note="pela data do pagamento"
					cents={summary.receivedCents}
				/>
				<Line
					label="(−) Imposto"
					note="das notas emitidas no mês; vence no mês seguinte"
					cents={summary.taxCents}
				/>
				<Line
					label="(−) Comissões"
					note="sobre os recebimentos do mês"
					cents={summary.commissionCents}
				/>
				<Line
					label="(−) Material repassado"
					note="dos atendimentos do mês"
					cents={summary.materialCents}
				/>
				<Line
					label="(=) Lucro antes das despesas"
					cents={summary.profitBeforeExpensesCents}
					strong
				/>
				<Line
					label="(−) Despesas"
					note="vencendo no mês, pagas ou não"
					cents={summary.expensesCents}
				/>
				<Line label="(=) Lucro líquido" cents={summary.netProfitCents} strong />
			</Lines>
		</Section>
	);
}

/** The invoices issued in the month: what "Faturamento" adds up, and its tax. */
export function InvoiceLines({
	clinic,
	month,
	count,
	summary,
}: {
	clinic: string;
	month: YearMonth;
	count: number;
	summary: MonthlySummary;
}) {
	return (
		<Section title="Notas fiscais do mês">
			<Lines>
				<Line
					label={
						<Link
							to="/$clinic/notas-fiscais"
							params={{ clinic }}
							search={{ month }}
							className={linkStyle}
						>
							Faturamento
						</Link>
					}
					note={
						count === 0
							? "nenhuma nota emitida"
							: counted(count, "nota emitida", "notas emitidas")
					}
					cents={summary.invoicedCents}
				/>
				<Line label="Imposto das notas" cents={summary.taxCents} />
			</Lines>
		</Section>
	);
}

/** What came in from appointments against other revenue, each a link to its receipts. */
export function SourceLines({
	clinic,
	month,
	rows,
	totalCents,
}: {
	clinic: string;
	month: YearMonth;
	rows: MonthStatement["bySource"];
	totalCents: Cents;
}) {
	return (
		<Section
			title="Recebido por origem"
			note="Tudo que entrou no mês, de atendimentos de qualquer mês e de outras receitas."
		>
			<Lines>
				{rows.map((row) => (
					<Line
						key={row.source}
						label={
							<Link
								to="/$clinic/recebimentos"
								params={{ clinic }}
								search={{ month, source: row.source }}
								className={linkStyle}
							>
								{SOURCE_LABELS[row.source]}
							</Link>
						}
						note={counted(row.count, "recebimento", "recebimentos")}
						cents={row.receivedCents}
					/>
				))}
				<Line label="Total" cents={totalCents} strong />
			</Lines>
			<p className="text-sm">
				<Link
					to="/$clinic/atendimentos"
					params={{ clinic }}
					search={{ month }}
					className={linkStyle}
				>
					Atendimentos do mês
				</Link>
			</p>
		</Section>
	);
}

/** The value of the month's appointments, received or not, by procedure. */
export function ProcedureLines({
	rows,
	totalCents,
}: {
	rows: MonthStatement["byProcedure"];
	totalCents: Cents;
}) {
	if (rows.length === 0) return null;
	return (
		<Section
			title="Valor dos atendimentos"
			note="Por procedimento, pela data do atendimento, recebido ou não."
		>
			<Lines>
				{rows.map((row) => (
					<Line
						key={row.procedureId ?? ""}
						label={row.procedureName ?? "Sem procedimento"}
						note={counted(row.appointmentCount, "atendimento", "atendimentos")}
						cents={row.billedCents}
					/>
				))}
				<Line label="Total" cents={totalCents} strong />
			</Lines>
		</Section>
	);
}

export function MethodLines({ rows }: { rows: MonthStatement["byMethod"] }) {
	if (rows.length === 0) return null;
	return (
		<Section title="Recebido por forma de pagamento">
			<Lines>
				{rows.map((row) => (
					<Line
						key={row.paymentMethodId ?? ""}
						label={row.paymentMethodName ?? "Forma não informada"}
						note={counted(row.count, "recebimento", "recebimentos")}
						cents={row.receivedCents}
					/>
				))}
			</Lines>
		</Section>
	);
}

type TransferRowView = MonthStatement["transfers"][number];

function transferNote(row: TransferRowView): string {
	return `comissão ${formatBRL(row.commissionCents)} + material ${formatBRL(row.materialCents)}`;
}

/** A partner's line: the whole row opens that partner's report of the month. */
function PartnerTransferLine({
	clinic,
	month,
	partner,
	row,
}: {
	clinic: string;
	month: YearMonth;
	partner: NonNullable<TransferRowView["partner"]>;
	row: TransferRowView;
}) {
	return (
		<li>
			<Link
				to="/$clinic/relatorios/parceiro"
				params={{ clinic }}
				search={{ month, partner: partner.id }}
				preload={false}
				className="flex min-h-12 items-center justify-between gap-3 px-4 py-2 hover:bg-accent"
			>
				<span className="min-w-0 break-words">
					<span className="flex flex-wrap items-center gap-2">
						<span className={`min-w-0 wrap-anywhere ${linkStyle}`}>{partner.name}</span>
						<InactiveBadge active={partner.active} />
					</span>
					<span className="block text-xs text-muted-foreground">
						{transferNote(row)}
					</span>
				</span>
				<span className="flex shrink-0 items-center gap-1">
					<Amount cents={row.transferCents} />
					<ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />
				</span>
			</Link>
		</li>
	);
}

/**
 * What each partner is owed in the month, and the material of appointments without
 * a partner; the lines add up to commissions plus material of the result
 * above. A partner's row opens that partner's report.
 */
export function TransferLines({
	clinic,
	month,
	rows,
	totalCents,
}: {
	clinic: string;
	month: YearMonth;
	rows: MonthStatement["transfers"];
	/** Commissions plus material of the month. */
	totalCents: Cents;
}) {
	if (rows.length === 0) return null;
	return (
		<Section title="Repasse por parceiro">
			<Lines>
				{rows.map((row) =>
					row.partner ? (
						<PartnerTransferLine
							key={row.partner.id}
							clinic={clinic}
							month={month}
							partner={row.partner}
							row={row}
						/>
					) : (
						<Line
							key="unassigned"
							label="Sem parceiro"
							note="material de atendimentos sem parceiro"
							cents={row.transferCents}
						/>
					),
				)}
				<Line label="Total" note="comissões + material" cents={totalCents} strong />
			</Lines>
		</Section>
	);
}

/** The month's expenses that count in the result, by category, each a link to them. */
export function ExpenseLines({
	clinic,
	month,
	rows,
	totalCents,
}: {
	clinic: string;
	month: YearMonth;
	rows: MonthStatement["expenses"];
	totalCents: Cents;
}) {
	return (
		<Section title="Despesas do mês">
			{rows.length === 0 ? (
				<p className="text-sm text-muted-foreground">Nenhuma despesa neste mês.</p>
			) : (
				<Lines>
					{rows.map((row) => (
						<Line
							key={row.categoryId}
							label={
								<Link
									to="/$clinic/despesas"
									params={{ clinic }}
									search={{ month, category: row.categoryId }}
									className={linkStyle}
								>
									{row.categoryName}
								</Link>
							}
							note={`${row.groupName} · ${counted(row.count, "despesa", "despesas")}`}
							cents={row.amountCents}
						/>
					))}
					<Line label="Total" cents={totalCents} strong />
				</Lines>
			)}
			<p className="text-sm">
				<Link
					to="/$clinic/despesas"
					params={{ clinic }}
					search={{ month }}
					className={linkStyle}
				>
					Ver ou alterar as despesas do mês
				</Link>
			</p>
		</Section>
	);
}
