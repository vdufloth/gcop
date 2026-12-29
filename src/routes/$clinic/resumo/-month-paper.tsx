import type { ReactNode } from "react";
import { overpaidNote } from "../../../components/appointment-list.tsx";
import { PaperLetterhead, PaperStyle } from "../../../components/paper.tsx";
import { SOURCE_LABELS } from "../../../components/receipt-source.ts";
import { formatDate, formatMonth, type IsoDate } from "../../../core/domain/dates.ts";
import { type Cents, formatBRL } from "../../../core/domain/money.ts";
import { counted } from "../../../core/domain/text.ts";
import type { MonthStatement } from "../../../core/use-cases/summaries.ts";
import {
	type FigureLine,
	invoicesNote,
	resultFigures,
	transferNote,
} from "./-month-figures.ts";

function Figures({ title, lines }: { title: string; lines: FigureLine[] }) {
	if (lines.length === 0) return null;
	return (
		// Without a margin at the end of a column, which alone could ask for a page.
		<section className="mb-[4mm] last:mb-0">
			<table className="paper-figures w-full border-collapse text-[9pt]">
				{/* In the table's head: a section that goes on says its name again. */}
				<thead>
					<tr>
						<th scope="colgroup" colSpan={2} className="text-left">
							<h3 className="text-[10pt] font-semibold">{title}</h3>
						</th>
					</tr>
				</thead>
				<tbody>
					{lines.map((line) => (
						<tr
							key={line.key ?? line.label}
							className={line.strong ? "font-bold" : "font-normal"}
						>
							<th
								scope="row"
								className="border-b py-[0.9mm] text-left align-top [font-weight:inherit] wrap-anywhere"
							>
								{line.label}
								{line.note ? (
									<span className="block text-[7.5pt] font-normal text-muted-foreground">
										{line.note}
									</span>
								) : null}
							</th>
							<td
								className={`border-b py-[0.9mm] pl-2 text-right align-top whitespace-nowrap tabular-nums ${
									line.cents < 0 ? "text-destructive" : ""
								}`}
							>
								{formatBRL(line.cents)}
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</section>
	);
}

const total = (cents: Cents, note?: string): FigureLine => ({
	key: "total",
	label: "Total",
	note,
	cents,
	strong: true,
});

/** Result, transfers, invoices and where the money came from. */
function LeftColumn({ statement }: { statement: MonthStatement }) {
	const { summary, transfers, bySource, invoiceCount } = statement;
	return (
		<div className="min-w-0">
			<Figures title="Resultado do mês" lines={resultFigures(summary)} />
			{transfers.length === 0 ? null : (
				<Figures
					title="Repasse por parceiro"
					lines={[
						...transfers.map((row) => ({
							key: row.partnerId ?? "unassigned",
							label: row.partner?.name ?? "Sem parceiro",
							note: row.partner
								? `${row.partner.active ? "" : "inativo · "}${transferNote(row)}`
								: "material de atendimentos sem parceiro",
							cents: row.transferCents,
						})),
						total(summary.transferTotalCents, "comissões + material"),
					]}
				/>
			)}
			<Figures
				title="Notas fiscais do mês"
				lines={[
					{
						label: "Faturamento",
						note: invoicesNote(invoiceCount),
						cents: summary.invoicedCents,
					},
					{ label: "Imposto das notas", cents: summary.taxCents },
				]}
			/>
			<Figures
				title="Recebido por origem"
				lines={[
					...bySource.map((row) => ({
						label: SOURCE_LABELS[row.source],
						note: counted(row.count, "recebimento", "recebimentos"),
						cents: row.receivedCents,
					})),
					total(summary.receivedCents),
				]}
			/>
		</div>
	);
}

/** Payment methods, procedures and expenses: the lists that may grow. */
function RightColumn({ statement }: { statement: MonthStatement }) {
	const { summary, byMethod, byProcedure, expenses } = statement;
	return (
		<div className="min-w-0">
			<Figures
				title="Recebido por forma de pagamento"
				lines={byMethod.map((row) => ({
					key: row.paymentMethodId ?? "none",
					label: row.paymentMethodName ?? "Forma não informada",
					note: counted(row.count, "recebimento", "recebimentos"),
					cents: row.receivedCents,
				}))}
			/>
			{byProcedure.length === 0 ? null : (
				<Figures
					title="Valor dos atendimentos"
					lines={[
						...byProcedure.map((row) => ({
							key: row.procedureId ?? "none",
							label: row.procedureName ?? "Sem procedimento",
							note: counted(row.appointmentCount, "atendimento", "atendimentos"),
							cents: row.billedCents,
						})),
						total(summary.billedCents),
					]}
				/>
			)}
			<Figures
				title="Despesas do mês"
				lines={[
					...expenses.map((row) => ({
						key: row.categoryId,
						label: row.categoryName,
						note: `${row.groupName} · ${counted(row.count, "despesa", "despesas")}`,
						cents: row.amountCents,
					})),
					total(summary.expensesCents),
				]}
			/>
		</div>
	);
}

function Headline({
	label,
	cents,
	children,
}: {
	label: string;
	cents: Cents;
	children?: ReactNode;
}) {
	return (
		<div className="min-w-0 px-[3mm] py-[2mm]">
			<dt className="text-[8.5pt]">{label}</dt>
			<dd
				className={`text-[12pt] font-semibold whitespace-nowrap tabular-nums ${cents < 0 ? "text-destructive" : ""}`}
			>
				{formatBRL(cents)}
			</dd>
			{children ? <dd className="text-[7.5pt]">{children}</dd> : null}
		</div>
	);
}

/**
 * The month on paper, whatever the screen: A4 standing, the four headline
 * figures and every section of the screen in two columns, which go on to other
 * pages when they are long. Shows only in print.
 */
export function MonthPaper({
	statement,
	today,
}: {
	statement: MonthStatement;
	today: IsoDate;
}) {
	const { summary, month } = statement;
	const title = `Resumo de ${formatMonth(month)}`;
	const about = [
		`${counted(summary.appointmentCount, "atendimento", "atendimentos")} no mês`,
		statement.forecast ? "Previsão: o mês ainda não chegou" : null,
		`Gerado em ${formatDate(today)}`,
	];
	return (
		<article className="paper-sheet hidden print:block">
			<PaperStyle runningHead={title} />
			<PaperLetterhead />
			<h2 className="text-lg font-semibold">{title}</h2>
			<p className="text-sm">{about.filter(Boolean).join(" · ")}</p>
			<dl className="my-[4mm] grid grid-cols-4 divide-x border">
				<Headline label="Faturamento" cents={summary.invoicedCents} />
				<Headline label="Recebido" cents={summary.receivedCents} />
				<Headline label="Em aberto" cents={summary.openCents}>
					{overpaidNote(summary.overpaidCents)}
				</Headline>
				<Headline label="Lucro líquido" cents={summary.netProfitCents} />
			</dl>
			<div className="grid grid-cols-2 gap-x-[7mm]">
				<LeftColumn statement={statement} />
				<RightColumn statement={statement} />
			</div>
		</article>
	);
}
