import { PaperLetterhead, PaperStyle } from "../../../../components/paper.tsx";
import { formatDate, formatMonth } from "../../../../core/domain/dates.ts";
import { type Cents, formatBRL } from "../../../../core/domain/money.ts";
import type {
	PartnerTransfers,
	TransferOverviewRow,
} from "../../../../core/use-cases/partner-reports.ts";
import { overviewPaidText } from "./-payment-text.ts";

const CELL = "border-b px-1.5 py-1 align-top wrap-anywhere";
const MONEY = `${CELL} text-right whitespace-nowrap tabular-nums`;

function Money({ cents }: { cents: Cents }) {
	return <td className={MONEY}>{formatBRL(cents)}</td>;
}

function PaperRow({ row }: { row: TransferOverviewRow }) {
	const { partner, paid } = row;
	return (
		<tr>
			<th scope="row" className={`${CELL} text-left font-medium`}>
				{partner?.name ?? "Sem parceiro"}
				{partner && !partner.active ? " (inativo)" : ""}
			</th>
			<Money cents={row.commissionCents} />
			<Money cents={row.materialCents} />
			<Money cents={row.transferCents} />
			<td className={CELL}>
				{paid
					? (overviewPaidText(paid, row.transferCents) ?? "—")
					: "Material de atendimentos sem parceiro: não vai para ninguém."}
			</td>
		</tr>
	);
}

/**
 * "Todos os parceiros" on paper: the clinic, the month and one table, a line per
 * partner with whether it was paid. Shows only in print.
 */
export function OverviewPaper({ transfers }: { transfers: PartnerTransfers }) {
	const month = formatMonth(transfers.month);
	return (
		<article className="paper-sheet hidden print:block">
			<PaperStyle runningHead={`Repasses – ${month}`} />
			<PaperLetterhead />
			<h2 className="text-lg font-semibold">Repasses aos parceiros</h2>
			<p className="text-sm">
				Mês: {month} · Gerado em {formatDate(transfers.generatedOn)}
			</p>
			<p className="mt-1 text-sm">
				Falta pagar:{" "}
				<span className="font-medium">{formatBRL(transfers.missingCents)}</span>
			</p>
			<table className="mt-3 w-full table-fixed border-collapse text-[9pt]">
				<caption className="sr-only">Repasses de {month}</caption>
				<colgroup>
					<col />
					<col className="w-[26mm]" />
					<col className="w-[26mm]" />
					<col className="w-[26mm]" />
					<col className="w-[60mm]" />
				</colgroup>
				<thead>
					<tr>
						{["Parceiro", "Comissões", "Material", "Total", "Pagamento"].map(
							(label, at) => (
								<th
									key={label}
									scope="col"
									className={`border-b px-1.5 py-1 font-medium ${at > 0 && at < 4 ? "text-right" : "text-left"}`}
								>
									{label}
								</th>
							),
						)}
					</tr>
				</thead>
				<tbody>
					{transfers.rows.map((row) => (
						<PaperRow key={row.partnerId ?? "unassigned"} row={row} />
					))}
					<tr className="font-semibold">
						<th scope="row" className={`${CELL} text-left`}>
							Total
						</th>
						<Money cents={transfers.commissionCents} />
						<Money cents={transfers.materialCents} />
						<Money cents={transfers.totalCents} />
						<td className={CELL} />
					</tr>
				</tbody>
			</table>
		</article>
	);
}
