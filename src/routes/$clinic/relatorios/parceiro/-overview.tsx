import { Link } from "@tanstack/react-router";
import { EmptyState } from "../../../../components/empty-state.tsx";
import { StatCards } from "../../../../components/stat-cards.tsx";
import { InactiveBadge } from "../../../../components/status-badge.tsx";
import { formatMonth } from "../../../../core/domain/dates.ts";
import { formatBRL } from "../../../../core/domain/money.ts";
import type {
	PartnerTransferRow,
	PartnerTransfers,
} from "../../../../core/use-cases/partner-reports.ts";

/**
 * Every partner's total of the month, each one a link to that partner's report.
 *
 * Example: `<TransfersOverview clinic="exemplo" transfers={transfers} />`.
 */
export function TransfersOverview({
	clinic,
	transfers,
}: {
	clinic: string;
	transfers: PartnerTransfers;
}) {
	if (transfers.partners.length === 0) {
		return (
			<EmptyState title="Nenhum parceiro cadastrado.">
				<Link
					to="/$clinic/configuracoes"
					params={{ clinic }}
					className="underline underline-offset-4"
				>
					Cadastrar em Configurações
				</Link>
			</EmptyState>
		);
	}
	return (
		<>
			<StatCards
				cards={[
					{
						label: "Total a repassar",
						valueCents: transfers.totalCents,
						note: "comissões + material",
					},
				]}
			/>
			{transfers.totalCents === 0 ? (
				<p role="status" className="text-sm text-muted-foreground">
					Nenhum repasse em {formatMonth(transfers.month)}.
				</p>
			) : null}
			<ul className="divide-y rounded-lg border">
				{transfers.partners.map((row) => (
					<TransferItem
						key={row.partner.id}
						clinic={clinic}
						month={transfers.month}
						row={row}
					/>
				))}
			</ul>
		</>
	);
}

function TransferItem({
	clinic,
	month,
	row,
}: {
	clinic: string;
	month: string;
	row: PartnerTransferRow;
}) {
	return (
		<li>
			<Link
				to="/$clinic/relatorios/parceiro"
				params={{ clinic }}
				search={{ month, partner: row.partner.id }}
				preload={false}
				className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-accent"
			>
				<span className="flex min-w-0 flex-col gap-0.5">
					<span className="flex flex-wrap items-center gap-2 font-medium break-words">
						{row.partner.name}
						<InactiveBadge active={row.partner.active} />
					</span>
					<span className="text-sm text-muted-foreground tabular-nums">
						Comissões {formatBRL(row.commissionCents)} · Material{" "}
						{formatBRL(row.materialCents)}
					</span>
					<span className="text-sm underline underline-offset-4">Ver relatório</span>
				</span>
				<span className="shrink-0 font-medium whitespace-nowrap tabular-nums">
					{formatBRL(row.totalCents)}
				</span>
			</Link>
		</li>
	);
}
