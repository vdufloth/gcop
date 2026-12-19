import { createFileRoute } from "@tanstack/react-router";
import { formatBRL } from "../../core/domain/money.ts";
import { getCurrentMonthSummary } from "../../server/clinic.functions.ts";

export const Route = createFileRoute("/$clinic/")({
	loader: ({ params }) =>
		getCurrentMonthSummary({ data: { clinicSlug: params.clinic } }),
	component: Dashboard,
});

function Dashboard() {
	const summary = Route.useLoaderData();
	const [year, month] = summary.month.split("-");
	const cards = [
		{ label: "Faturamento", value: summary.revenueCents },
		{ label: "Recebido", value: summary.receivedCents },
		{ label: "Em aberto", value: summary.openCents },
		{ label: "Lucro líquido", value: summary.netProfitCents },
	];

	return (
		<section>
			<h1 className="text-lg font-semibold">
				Resumo de {month}/{year}
			</h1>
			<dl className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
				{cards.map((card) => (
					<div key={card.label} className="rounded-lg border p-4">
						<dt className="text-sm text-muted-foreground">{card.label}</dt>
						<dd className="mt-1 text-xl font-semibold tabular-nums">
							{formatBRL(card.value)}
						</dd>
					</div>
				))}
			</dl>
			<p className="mt-6 text-sm text-muted-foreground">
				{summary.entryCount} lançamento(s) no mês.
			</p>
		</section>
	);
}
