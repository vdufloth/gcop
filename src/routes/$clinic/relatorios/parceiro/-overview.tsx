import { Link } from "@tanstack/react-router";
import { EmptyState } from "../../../../components/empty-state.tsx";
import { StatCards } from "../../../../components/stat-cards.tsx";
import { InactiveBadge } from "../../../../components/status-badge.tsx";
import { formatMonth } from "../../../../core/domain/dates.ts";
import { formatBRL } from "../../../../core/domain/money.ts";
import type { TransferRow } from "../../../../core/domain/transfers.ts";
import type { PartnerTransfers } from "../../../../core/use-cases/partner-reports.ts";
import type { PartnerReportSearch } from "./-report-search.ts";

/**
 * Every partner's total of the month, each one a link to that partner's
 * report, and the material of appointments without a partner, so the three totals
 * are the month statement's commission, material and transfer.
 *
 * Example: `<TransfersOverview clinic="exemplo" transfers={transfers} names={undefined} />`.
 */
export function TransfersOverview({
	clinic,
	transfers,
	names,
}: {
	clinic: string;
	transfers: PartnerTransfers;
	/** How the reports opened from here show patients (the device's choice). */
	names: PartnerReportSearch["names"];
}) {
	if (transfers.rows.length === 0) {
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
					{ label: "Comissões", valueCents: transfers.commissionCents },
					{ label: "Material", valueCents: transfers.materialCents },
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
				{transfers.rows.map((row) => (
					<li key={row.partnerId ?? "unassigned"}>
						{row.partner ? (
							<PartnerItem
								clinic={clinic}
								search={{ month: transfers.month, partner: row.partner.id, names }}
								partner={row.partner}
								row={row}
							/>
						) : (
							<UnassignedItem row={row} />
						)}
					</li>
				))}
			</ul>
		</>
	);
}

const ITEM = "flex items-start justify-between gap-3 px-4 py-3";

function Amounts({ row }: { row: TransferRow }) {
	return (
		<span className="text-sm text-muted-foreground tabular-nums">
			Comissões {formatBRL(row.commissionCents)} · Material{" "}
			{formatBRL(row.materialCents)}
		</span>
	);
}

function Total({ row }: { row: TransferRow }) {
	return (
		<span className="shrink-0 font-medium whitespace-nowrap tabular-nums">
			{formatBRL(row.transferCents)}
		</span>
	);
}

function PartnerItem({
	clinic,
	search,
	partner,
	row,
}: {
	clinic: string;
	search: PartnerReportSearch;
	partner: NonNullable<TransferRow["partner"]>;
	row: TransferRow;
}) {
	return (
		<Link
			to="/$clinic/relatorios/parceiro"
			params={{ clinic }}
			search={search}
			preload={false}
			className={`${ITEM} hover:bg-accent`}
		>
			<span className="flex min-w-0 flex-col gap-0.5">
				<span className="flex flex-wrap items-center gap-2 font-medium">
					<span className="min-w-0 wrap-anywhere">{partner.name}</span>
					<InactiveBadge active={partner.active} />
				</span>
				<Amounts row={row} />
				<span className="text-sm underline underline-offset-4">Ver relatório</span>
			</span>
			<Total row={row} />
		</Link>
	);
}

/** Material of appointments registered without a partner: owed to no one's report. */
function UnassignedItem({ row }: { row: TransferRow }) {
	return (
		<div className={ITEM}>
			<span className="flex min-w-0 flex-col gap-0.5">
				<span className="font-medium">Sem parceiro</span>
				<Amounts row={row} />
				<span className="text-sm text-muted-foreground">
					Material de atendimentos sem parceiro: sai do lucro, mas não entra no
					relatório de nenhum parceiro.
				</span>
			</span>
			<Total row={row} />
		</div>
	);
}
