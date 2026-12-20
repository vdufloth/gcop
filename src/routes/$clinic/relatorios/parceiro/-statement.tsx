import { getRouteApi } from "@tanstack/react-router";
import { ClinicLogo } from "../../../../components/clinic-logo.tsx";
import { EmptyState } from "../../../../components/empty-state.tsx";
import { Section } from "../../../../components/section.tsx";
import { StatCards } from "../../../../components/stat-cards.tsx";
import { InactiveBadge } from "../../../../components/status-badge.tsx";
import { WideOrStacked } from "../../../../components/wide-table.tsx";
import { formatDate, formatMonth } from "../../../../core/domain/dates.ts";
import { formatBRL, formatPercent } from "../../../../core/domain/money.ts";
import type {
	CommissionRow,
	MaterialRow,
	PartnerReportView,
} from "../../../../core/use-cases/partner-reports.ts";
import { entryOrigin } from "./-report-labels.ts";

const clinicRoute = getRouteApi("/$clinic");

/*
 * Each list is rendered twice (`WideOrStacked`): stacked rows for narrow
 * screens and a real table for wide ones and for paper.
 */
const STACKED = "divide-y rounded-lg border";
// On paper: a smaller type and tighter cells, so a name fits its line on A4.
const TABLE = "w-full border-collapse text-sm print:text-[9pt]";
const HEAD =
	"border-b px-2 py-1.5 text-left align-bottom font-medium whitespace-nowrap print:px-1.5 print:py-1";
const CELL = "border-b px-2 py-1.5 align-top break-words print:px-1.5 print:py-1";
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
		<article className="partner-report flex flex-col gap-4">
			<StatementHeading clinic={clinic} report={report} />
			<div className="print:hidden">
				<StatCards
					cards={[
						{ label: "Comissões", valueCents: report.commissionTotalCents },
						{ label: "Material", valueCents: report.materialTotalCents },
						{ label: "Total a receber", valueCents: report.totalCents },
					]}
				/>
			</div>
			{empty ? (
				<EmptyState
					title={`Nada a repassar para ${report.partner.name} em ${formatMonth(report.month)}.`}
				>
					Não há recebimentos nem material deste parceiro no mês.
				</EmptyState>
			) : (
				<>
					<CommissionSection report={report} />
					<MaterialSection report={report} />
					<StatementTotals report={report} />
				</>
			)}
		</article>
	);
}

/**
 * On paper the report opens with the clinic: its logo (when it has one) and
 * its name. On screen the app's header already shows both.
 */
function PaperLetterhead({ clinic, name }: { clinic: string; name: string }) {
	const { shell } = clinicRoute.useRouteContext();
	return (
		<div className="hidden items-center gap-3 print:flex">
			<ClinicLogo
				clinic={clinic}
				name={name}
				version={shell.clinic.logoVersion}
				className="max-h-[18mm] max-w-[50mm]"
			/>
			<p className="text-sm">{name}</p>
		</div>
	);
}

function StatementHeading({
	clinic,
	report,
}: {
	clinic: string;
	report: PartnerReportView;
}) {
	return (
		<div className="flex flex-col gap-1">
			<PaperLetterhead clinic={clinic} name={report.clinicName} />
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
					{entryOrigin(line.entryKind, line.entryDate)} ·{" "}
					{formatBRL(line.receivedCents)} × {formatPercent(line.commissionRateBps)}
				</span>
			</span>
			<span className={`shrink-0 font-medium ${MONEY}`}>
				{formatBRL(line.commissionCents)}
			</span>
		</li>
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
			<thead>
				<tr>
					<th scope="col" className={HEAD}>
						Recebido em
					</th>
					<th scope="col" className={HEAD}>
						Paciente / pagador
					</th>
					<th scope="col" className={HEAD}>
						Procedimento / contrato
					</th>
					<th scope="col" className={HEAD}>
						Lançado em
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
							{formatDate(line.entryDate)}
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
			</tbody>
		</table>
	);
}

function MaterialSection({ report }: { report: PartnerReportView }) {
	return (
		<Section
			level={3}
			title="Material a repassar"
			note="Material dos lançamentos com data no mês."
		>
			{report.materials.length === 0 ? (
				<EmptyState title="Nenhum material deste parceiro no mês." />
			) : (
				<WideOrStacked
					printWide
					stacked={
						<ul className={STACKED}>
							{report.materials.map((line) => (
								<MaterialItem key={line.entryId} line={line} />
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
					{[entryOrigin(line.entryKind, line.entryDate), line.what]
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
			<thead>
				<tr>
					<th scope="col" className={HEAD}>
						Lançado em
					</th>
					<th scope="col" className={HEAD}>
						Paciente / pagador
					</th>
					<th scope="col" className={HEAD}>
						Procedimento / contrato
					</th>
					<th scope="col" className={`${HEAD} text-right`}>
						Material
					</th>
				</tr>
			</thead>
			<tbody>
				{report.materials.map((line) => (
					<tr key={line.entryId}>
						<td className={`${CELL} whitespace-nowrap`}>
							{formatDate(line.entryDate)}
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
			</tbody>
		</table>
	);
}

function StatementTotals({ report }: { report: PartnerReportView }) {
	const rows: [string, number][] = [
		["Comissões", report.commissionTotalCents],
		["Material", report.materialTotalCents],
	];
	return (
		<dl className="report-totals w-full rounded-lg border p-4 text-sm sm:ml-auto sm:max-w-xs print:ml-auto print:max-w-xs">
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
