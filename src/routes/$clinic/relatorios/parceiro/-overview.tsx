import { Link } from "@tanstack/react-router";
import { EmptyState } from "../../../../components/empty-state.tsx";
import { type StatCard, StatCards } from "../../../../components/stat-cards.tsx";
import { InactiveBadge } from "../../../../components/status-badge.tsx";
import { useClinicOptions } from "../../../../components/use-clinic.ts";
import { formatMonth, type IsoDate } from "../../../../core/domain/dates.ts";
import { formatBRL } from "../../../../core/domain/money.ts";
import type { TransferRow } from "../../../../core/domain/transfers.ts";
import type {
	PartnerTransfers,
	TransferOverviewRow,
	TransferPaidView,
} from "../../../../core/use-cases/partner-reports.ts";
import { OverviewPaper } from "./-overview-paper.tsx";
import { TransferStatusBadge } from "./-payment-badge.tsx";
import {
	type PayableTransfer,
	PaymentButton,
	useTransferPaymentDialogs,
} from "./-payment-dialogs.tsx";
import { differenceText, dueText, paidText } from "./-payment-text.ts";
import type { PartnerReportSearch } from "./-report-search.ts";

/** "Falta pagar", with the due date while something is missing; no card in a month without transfers. */
function missingCard(transfers: PartnerTransfers, today: IsoDate): StatCard[] {
	const payable = transfers.rows.some(
		({ paid }) => paid !== null && paid.settlement.status !== "none",
	);
	if (!payable) return [];
	const { missingCents, dueDate } = transfers;
	return [
		{
			label: "Falta pagar",
			valueCents: missingCents,
			note: missingCents === 0 ? "tudo pago" : dueText(dueDate, today).toLowerCase(),
		},
	];
}

/**
 * Every partner's total of the month, whether it was paid, and the way to each
 * partner's report; and the material of appointments without a partner, so the
 * first three totals are the month statement's commission, material and
 * transfer. On paper it is one table (`OverviewPaper`).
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
	const { today } = useClinicOptions();
	const payments = useTransferPaymentDialogs({ clinic, today });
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
			<div className="flex flex-col gap-4 print:hidden">
				<StatCards
					cards={[
						{ label: "Comissões", valueCents: transfers.commissionCents },
						{ label: "Material", valueCents: transfers.materialCents },
						{
							label: "Total a repassar",
							valueCents: transfers.totalCents,
							note: "comissões + material",
						},
						...missingCard(transfers, today),
					]}
				/>
				{transfers.totalCents === 0 ? (
					<p role="status" className="text-sm text-muted-foreground">
						Nenhum repasse em {formatMonth(transfers.month)}.
					</p>
				) : null}
				<ul className="divide-y rounded-lg border">
					{transfers.rows.map((row) => (
						<li
							key={row.partnerId ?? "unassigned"}
							className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-start sm:justify-between"
						>
							{row.partner && row.paid ? (
								<PartnerItem
									clinic={clinic}
									search={{ month: transfers.month, partner: row.partner.id, names }}
									partner={row.partner}
									paid={row.paid}
									row={row}
									today={today}
									onPay={payments.pay}
								/>
							) : (
								<UnassignedItem row={row} />
							)}
						</li>
					))}
				</ul>
			</div>
			<OverviewPaper transfers={transfers} />
			{payments.dialogs}
		</>
	);
}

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

/** The amount and the button: under the partner on a phone, on the right from `sm`. */
const SIDE =
	"flex shrink-0 flex-wrap items-center justify-between gap-2 sm:flex-col sm:items-end";

function PartnerItem({
	clinic,
	search,
	partner,
	paid,
	row,
	today,
	onPay,
}: {
	clinic: string;
	search: PartnerReportSearch & { month: string };
	partner: NonNullable<TransferRow["partner"]>;
	paid: TransferPaidView;
	row: TransferOverviewRow;
	today: IsoDate;
	onPay: (transfer: PayableTransfer) => void;
}) {
	const { transferCents: totalCents } = row;
	const transfer = { ...paid, partner, month: search.month, totalCents };
	const standing = [paidText(paid, today), differenceText(paid.settlement, totalCents)];
	return (
		<>
			<div className="flex min-w-0 flex-col items-start gap-0.5">
				<span className="flex max-w-full flex-wrap items-center gap-2 font-medium">
					<span className="min-w-0 wrap-anywhere">{partner.name}</span>
					<InactiveBadge active={partner.active} />
					<TransferStatusBadge settlement={paid.settlement} />
				</span>
				<Amounts row={row} />
				{standing[0] ? (
					<span className="text-sm">{standing.filter(Boolean).join(". ")}</span>
				) : null}
				<Link
					to="/$clinic/relatorios/parceiro"
					params={{ clinic }}
					search={search}
					preload={false}
					className="inline-flex items-center text-sm underline underline-offset-4 max-xl:min-h-11"
				>
					Ver relatório<span className="sr-only"> de {partner.name}</span>
				</Link>
			</div>
			<div className={SIDE}>
				<Total row={row} />
				<PaymentButton transfer={transfer} onPay={onPay} />
			</div>
		</>
	);
}

/** Material of appointments registered without a partner: owed to no one's report. */
function UnassignedItem({ row }: { row: TransferRow }) {
	return (
		<>
			<span className="flex min-w-0 flex-col gap-0.5">
				<span className="font-medium">Sem parceiro</span>
				<Amounts row={row} />
				<span className="text-sm text-muted-foreground">
					Material de atendimentos sem parceiro: sai do lucro, mas não entra no
					relatório de nenhum parceiro.
				</span>
			</span>
			<div className={SIDE}>
				<Total row={row} />
			</div>
		</>
	);
}
