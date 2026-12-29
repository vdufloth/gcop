import { EmptyState } from "../../../../components/empty-state.tsx";
import { PaperLetterhead } from "../../../../components/paper.tsx";
import { Section } from "../../../../components/section.tsx";
import { StatCards } from "../../../../components/stat-cards.tsx";
import { InactiveBadge } from "../../../../components/status-badge.tsx";
import { useClinicOptions } from "../../../../components/use-clinic.ts";
import { WideOrStacked } from "../../../../components/wide-table.tsx";
import { formatDate, formatMonth } from "../../../../core/domain/dates.ts";
import { type Cents, formatBRL, formatPercent } from "../../../../core/domain/money.ts";
import type {
	CommissionRow,
	MaterialRow,
	PartnerReportView,
} from "../../../../core/use-cases/partner-reports.ts";
import { TransferStatusBadge } from "./-payment-badge.tsx";
import { PaymentButton, useTransferPaymentDialogs } from "./-payment-dialogs.tsx";
import { differenceText, paidText, paperPaidText } from "./-payment-text.ts";
import { appointmentOrigin } from "./-report-labels.ts";

/*
 * Each list is rendered twice (`WideOrStacked`): stacked rows for narrow
 * screens and a real table for wide ones and for paper.
 */
const STACKED = "divide-y rounded-lg border";
// On paper: a smaller type and tighter cells, so a name fits its line on A4.
const TABLE = "w-full border-collapse text-sm print:table-fixed print:text-[9pt]";
const HEAD =
	"border-b px-2 py-1.5 text-left align-bottom font-medium whitespace-nowrap print:px-1.5 print:py-1 print:whitespace-normal";
const CELL = "border-b px-2 py-1.5 align-top wrap-anywhere print:px-1.5 print:py-1";
const MONEY = "text-right whitespace-nowrap tabular-nums";

/**
 * One partner's report of a month: commissions, material and the total to
 * receive. It is the printable area (`.partner-report`, see `-print-style.tsx`).
 *
 * Example: `<PartnerStatement clinic="exemplo" report={report} />`.
 */
export function PartnerStatement({
	clinic,
	report,
}: {
	clinic: string;
	report: PartnerReportView;
}) {
	const empty = report.commissions.length === 0 && report.materials.length === 0;
	return (
		<article className="paper-sheet partner-report flex flex-col gap-4">
			<StatementHeading report={report} />
			<div className="print:hidden">
				<StatCards
					cards={[
						{ label: "Comissões", valueCents: report.commissionTotalCents },
						{ label: "Material", valueCents: report.materialTotalCents },
						{ label: "Total a receber", valueCents: report.totalCents },
					]}
				/>
			</div>
			<PaymentBox clinic={clinic} report={report} />
			{empty ? (
				<EmptyState
					title={`Nada a repassar para ${report.partner.name} em ${formatMonth(report.month)}.`}
				>
					Não há recebimentos nem material deste parceiro no mês.
				</EmptyState>
			) : (
				<>
					<CommissionSection report={report} />
					{/* Without material, paper says so in the commissions' table. */}
					<div className={report.materials.length === 0 ? "print:hidden" : "contents"}>
						<MaterialSection report={report} />
					</div>
					<StatementTotals report={report} />
				</>
			)}
		</article>
	);
}

/** Whether the transfer was paid, and the way to say so; not in a month with nothing to pay. */
function PaymentBox({ clinic, report }: { clinic: string; report: PartnerReportView }) {
	const { today } = useClinicOptions();
	const payments = useTransferPaymentDialogs({ clinic, today });
	const difference = differenceText(report.settlement, report.totalCents);
	const paid = paidText(report, today);
	return (
		<>
			{paid === null ? null : (
				<section
					aria-label="Pagamento do repasse"
					className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between print:hidden"
				>
					<div className="flex min-w-0 flex-col gap-0.5">
						<div className="flex flex-wrap items-center gap-2">
							<h3 className="font-medium">Pagamento do repasse</h3>
							<TransferStatusBadge settlement={report.settlement} />
						</div>
						<p className="text-sm">{paid}</p>
						{difference ? (
							<p className="text-sm text-muted-foreground">{difference}</p>
						) : null}
					</div>
					<div className="shrink-0">
						<PaymentButton transfer={report} onPay={payments.pay} />
					</div>
				</section>
			)}
			{payments.dialogs}
		</>
	);
}

function StatementHeading({ report }: { report: PartnerReportView }) {
	const paidOnPaper = paperPaidText(report, report.totalCents);
	return (
		<div className="flex flex-col gap-1">
			<PaperLetterhead />
			{/* The badge sits beside the heading, not in it: the heading's name is the partner's. */}
			<div className="flex flex-wrap items-center gap-2">
				<h2 className="min-w-0 text-lg font-semibold wrap-anywhere">
					<span className="hidden print:inline">Relatório do parceiro — </span>
					{report.partner.name}
				</h2>
				<span className="print:hidden">
					<InactiveBadge active={report.partner.active} />
				</span>
			</div>
			<p className="text-sm">
				Mês: <span className="font-medium">{formatMonth(report.month)}</span>
				<span className="text-muted-foreground">
					{" "}
					· Gerado em {formatDate(report.generatedOn)}
				</span>
			</p>
			{report.patientNamesHidden ? (
				<p className="text-sm text-muted-foreground">
					Pacientes identificados pelas iniciais.
				</p>
			) : null}
			{/* On paper the answer comes first; the screen has the cards for it. */}
			<p className="hidden text-base print:block">
				Total a receber:{" "}
				<span className="font-semibold tabular-nums">
					{formatBRL(report.totalCents)}
				</span>
				<span className="text-sm">
					{" "}
					(comissões {formatBRL(report.commissionTotalCents)} + material{" "}
					{formatBRL(report.materialTotalCents)})
				</span>
			</p>
			{paidOnPaper ? <p className="hidden text-sm print:block">{paidOnPaper}</p> : null}
		</div>
	);
}

function CommissionSection({ report }: { report: PartnerReportView }) {
	return (
		<Section
			level={3}
			title="Comissões"
			note="Sobre o que foi recebido no mês, com o percentual de cada recebimento."
		>
			{report.commissions.length === 0 ? (
				<EmptyState title="Nenhum recebimento deste parceiro no mês." />
			) : (
				<WideOrStacked
					printWide
					stacked={
						<ul className={STACKED}>
							{report.commissions.map((line) => (
								<CommissionItem key={line.receiptId} line={line} />
							))}
						</ul>
					}
					wide={<CommissionTable report={report} />}
				/>
			)}
		</Section>
	);
}

function CommissionItem({ line }: { line: CommissionRow }) {
	return (
		<li className="flex items-start justify-between gap-3 px-4 py-3">
			<span className="flex min-w-0 flex-col gap-0.5">
				<span className="font-medium break-words">{line.billedTo}</span>
				<span className="text-sm break-words text-muted-foreground">
					{[`Recebido em ${formatDate(line.receiptDate)}`, line.what]
						.filter(Boolean)
						.join(" · ")}
				</span>
				<span className="text-sm text-muted-foreground tabular-nums">
					{appointmentOrigin(line.appointmentDate)} · {formatBRL(line.receivedCents)} ×{" "}
					{formatPercent(line.commissionRateBps)}
				</span>
			</span>
			<span className={`shrink-0 font-medium ${MONEY}`}>
				{formatBRL(line.commissionCents)}
			</span>
		</li>
	);
}

/**
 * The widths of a table's columns on paper, the same whatever the month has:
 * dates and amounts take what they need and the names share the rest (186 mm
 * between the margins). On screen the browser sizes them.
 */
function PaperWidths({ columns }: { columns: readonly (readonly [string, string])[] }) {
	return (
		<colgroup>
			{columns.map(([name, width]) => (
				<col key={name} className={width} />
			))}
		</colgroup>
	);
}

const COMMISSION_WIDTHS = [
	["received-on", "print:w-[23mm]"],
	["billed-to", ""],
	["what", ""],
	["attended-on", "print:w-[23mm]"],
	["received", "print:w-[25mm]"],
	["rate", "print:w-[15mm]"],
	["commission", "print:w-[25mm]"],
] as const;

const MATERIAL_WIDTHS = [
	["attended-on", "print:w-[23mm]"],
	["billed-to", ""],
	["what", ""],
	["material", "print:w-[25mm]"],
] as const;

/**
 * The total to receive as the last row of the last table, on paper only: a box
 * after the table could fall alone on a page, a row never comes without others.
 */
function PaperTotalRow({ cents, columns }: { cents: Cents; columns: number }) {
	return (
		<tr className="report-total hidden font-bold print:table-row">
			<th scope="row" className={`${CELL} text-left`} colSpan={columns - 1}>
				Total a receber
			</th>
			<td className={`${CELL} ${MONEY}`}>{formatBRL(cents)}</td>
		</tr>
	);
}

/**
 * The end of the commissions in a month without material, on paper only: it
 * says so in a row, in place of the empty section, so the total comes last.
 */
function PaperNoMaterialRows({ cents }: { cents: Cents }) {
	return (
		<>
			<tr className="hidden print:table-row">
				<th scope="row" className={`${CELL} text-left font-medium`} colSpan={6}>
					Material a repassar: nenhum no mês
				</th>
				<td className={`${CELL} ${MONEY}`}>{formatBRL(0)}</td>
			</tr>
			<PaperTotalRow cents={cents} columns={7} />
		</>
	);
}

/** Names a table for screen readers; the section's heading already shows it. */
function Caption({ children }: { children: string }) {
	return <caption className="sr-only">{children}</caption>;
}

function CommissionTable({ report }: { report: PartnerReportView }) {
	return (
		<table className={TABLE}>
			<Caption>{`Comissões de ${report.partner.name} em ${formatMonth(report.month)}`}</Caption>
			<PaperWidths columns={COMMISSION_WIDTHS} />
			<thead>
				<tr>
					<th scope="col" className={HEAD}>
						Recebido em
					</th>
					<th scope="col" className={HEAD}>
						Paciente / pagador
					</th>
					<th scope="col" className={HEAD}>
						Procedimento / descrição
					</th>
					<th scope="col" className={HEAD}>
						Atendido em
					</th>
					<th scope="col" className={`${HEAD} text-right`}>
						Recebido
					</th>
					<th scope="col" className={`${HEAD} text-right`}>
						%
					</th>
					<th scope="col" className={`${HEAD} text-right`}>
						Comissão
					</th>
				</tr>
			</thead>
			<tbody>
				{report.commissions.map((line) => (
					<tr key={line.receiptId}>
						<td className={`${CELL} whitespace-nowrap`}>
							{formatDate(line.receiptDate)}
						</td>
						<td className={CELL}>{line.billedTo}</td>
						<td className={CELL}>{line.what ?? "—"}</td>
						<td className={`${CELL} whitespace-nowrap`}>
							{line.appointmentDate === null ? "—" : formatDate(line.appointmentDate)}
						</td>
						<td className={`${CELL} ${MONEY}`}>{formatBRL(line.receivedCents)}</td>
						<td className={`${CELL} ${MONEY}`}>
							{formatPercent(line.commissionRateBps)}
						</td>
						<td className={`${CELL} ${MONEY}`}>{formatBRL(line.commissionCents)}</td>
					</tr>
				))}
				<tr className="font-semibold">
					<th scope="row" className={`${CELL} text-left`} colSpan={4}>
						Total das comissões ({report.commissions.length})
					</th>
					<td className={`${CELL} ${MONEY}`}>{formatBRL(report.receivedTotalCents)}</td>
					<td className={CELL} />
					<td className={`${CELL} ${MONEY}`}>
						{formatBRL(report.commissionTotalCents)}
					</td>
				</tr>
				{report.materials.length === 0 ? (
					<PaperNoMaterialRows cents={report.totalCents} />
				) : null}
			</tbody>
		</table>
	);
}

function MaterialSection({ report }: { report: PartnerReportView }) {
	return (
		<Section
			level={3}
			title="Material a repassar"
			note="Material dos atendimentos com data no mês."
		>
			{report.materials.length === 0 ? (
				<EmptyState title="Nenhum material deste parceiro no mês." />
			) : (
				<WideOrStacked
					printWide
					stacked={
						<ul className={STACKED}>
							{report.materials.map((line) => (
								<MaterialItem key={line.appointmentId} line={line} />
							))}
						</ul>
					}
					wide={<MaterialTable report={report} />}
				/>
			)}
		</Section>
	);
}

function MaterialItem({ line }: { line: MaterialRow }) {
	return (
		<li className="flex items-start justify-between gap-3 px-4 py-3">
			<span className="flex min-w-0 flex-col gap-0.5">
				<span className="font-medium break-words">{line.billedTo}</span>
				<span className="text-sm break-words text-muted-foreground">
					{[appointmentOrigin(line.appointmentDate), line.what]
						.filter(Boolean)
						.join(" · ")}
				</span>
			</span>
			<span className={`shrink-0 font-medium ${MONEY}`}>
				{formatBRL(line.materialCents)}
			</span>
		</li>
	);
}

function MaterialTable({ report }: { report: PartnerReportView }) {
	return (
		<table className={TABLE}>
			<Caption>{`Material a repassar a ${report.partner.name} em ${formatMonth(report.month)}`}</Caption>
			<PaperWidths columns={MATERIAL_WIDTHS} />
			<thead>
				<tr>
					<th scope="col" className={HEAD}>
						Atendido em
					</th>
					<th scope="col" className={HEAD}>
						Paciente
					</th>
					<th scope="col" className={HEAD}>
						Procedimento
					</th>
					<th scope="col" className={`${HEAD} text-right`}>
						Material
					</th>
				</tr>
			</thead>
			<tbody>
				{report.materials.map((line) => (
					<tr key={line.appointmentId}>
						<td className={`${CELL} whitespace-nowrap`}>
							{formatDate(line.appointmentDate)}
						</td>
						<td className={CELL}>{line.billedTo}</td>
						<td className={CELL}>{line.what ?? "—"}</td>
						<td className={`${CELL} ${MONEY}`}>{formatBRL(line.materialCents)}</td>
					</tr>
				))}
				<tr className="font-semibold">
					<th scope="row" className={`${CELL} text-left`} colSpan={3}>
						Total do material ({report.materials.length})
					</th>
					<td className={`${CELL} ${MONEY}`}>{formatBRL(report.materialTotalCents)}</td>
				</tr>
				<PaperTotalRow cents={report.totalCents} columns={4} />
			</tbody>
		</table>
	);
}

/** The month's total after the lists, on screen; paper has it in the last table. */
function StatementTotals({ report }: { report: PartnerReportView }) {
	const rows: [string, number][] = [
		["Comissões", report.commissionTotalCents],
		["Material", report.materialTotalCents],
	];
	return (
		<dl className="w-full rounded-lg border p-4 text-sm sm:ml-auto sm:max-w-xs print:hidden">
			{rows.map(([label, cents]) => (
				<div key={label} className="flex justify-between gap-4 py-0.5">
					<dt>{label}</dt>
					<dd className={MONEY}>{formatBRL(cents)}</dd>
				</div>
			))}
			<div className="mt-1 flex justify-between gap-4 border-t pt-2 text-base font-semibold">
				<dt>Total a receber</dt>
				<dd className={MONEY}>{formatBRL(report.totalCents)}</dd>
			</div>
		</dl>
	);
}
