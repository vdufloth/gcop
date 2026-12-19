import { createFileRoute, Link } from "@tanstack/react-router";
import { HandCoins, Plus } from "lucide-react";
import { EmptyState } from "../../components/empty-state.tsx";
import { EntryList, overpaidNote } from "../../components/entry-list.tsx";
import { StatCards } from "../../components/stat-cards.tsx";
import { Button } from "../../components/ui/button.tsx";
import { formatMonth } from "../../core/domain/dates.ts";
import { formatBRL } from "../../core/domain/money.ts";
import { getCurrentMonthSummary } from "../../server/clinic.functions.ts";
import { findOpenEntries } from "../../server/entries.functions.ts";

/** How many open entries the home screen lists. */
const OPEN_ENTRIES_SHOWN = 10;

export const Route = createFileRoute("/$clinic/")({
	loader: async ({ params }) => {
		const clinicSlug = params.clinic;
		const [summary, open] = await Promise.all([
			getCurrentMonthSummary({ data: { clinicSlug } }),
			findOpenEntries({
				data: { clinicSlug, input: { limit: OPEN_ENTRIES_SHOWN } },
			}),
		]);
		return { summary, open };
	},
	component: Dashboard,
});

function Dashboard() {
	const { summary, open } = Route.useLoaderData();
	const { clinic } = Route.useParams();

	return (
		<section className="flex flex-col gap-4">
			<h1 className="text-lg font-semibold">Resumo de {formatMonth(summary.month)}</h1>
			<Link
				to="/$clinic/resumo/$month"
				params={{ clinic, month: summary.month }}
				aria-label={`Ver o resumo de ${formatMonth(summary.month)} em detalhe`}
				className="block rounded-lg hover:bg-accent/50"
			>
				<StatCards
					cards={[
						{ label: "Faturamento", valueCents: summary.revenueCents },
						{ label: "Recebido", valueCents: summary.receivedCents },
						{
							label: "Em aberto",
							valueCents: summary.openCents,
							note: overpaidNote(summary.overpaidCents),
						},
						{
							label: "Lucro líquido",
							valueCents: summary.netProfitCents,
							note: "após material e custos fixos",
						},
					]}
				/>
			</Link>
			<p className="text-sm text-muted-foreground">
				{summary.entryCount} lançamento(s) no mês. Recebido e Lucro líquido seguem a
				data do pagamento; Faturamento e Em aberto, a data do lançamento.{" "}
				<Link
					to="/$clinic/resumo/$month"
					params={{ clinic, month: summary.month }}
					className="underline"
				>
					Ver o resumo do mês
				</Link>
			</p>
			<div className="flex flex-wrap gap-2">
				<Button asChild>
					<Link to="/$clinic/lancamentos/novo" params={{ clinic }}>
						<Plus aria-hidden="true" />
						Novo lançamento
					</Link>
				</Button>
				<Button variant="outline" asChild>
					<Link to="/$clinic/recebimentos" params={{ clinic }} search={{ new: true }}>
						<HandCoins aria-hidden="true" />
						Registrar recebimento
					</Link>
				</Button>
			</div>

			<h2 className="mt-2 font-medium">Lançamentos em aberto</h2>
			{open.entries.length === 0 ? (
				<EmptyState title="Nenhum lançamento em aberto." />
			) : (
				<EntryList clinic={clinic} entries={open.entries} />
			)}
			{open.total.count > 0 ? (
				<p className="text-sm text-muted-foreground">
					{open.hasMore ? `Mostrando os ${open.entries.length} mais antigos. ` : null}
					<Link
						to="/$clinic/lancamentos/em-aberto"
						params={{ clinic }}
						className="underline"
					>
						Ver os {open.total.count} em aberto de todos os meses
					</Link>{" "}
					({formatBRL(open.total.openCents)} a receber).
				</p>
			) : null}

			{/* SLOT — fase 5 (retornos): atrasados e próximos entram aqui. */}
			<h2 className="mt-2 font-medium">Retornos</h2>
			<EmptyState title="Em breve">
				Os retornos atrasados e os próximos aparecerão aqui.
			</EmptyState>
		</section>
	);
}
