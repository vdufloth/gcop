import { Check, Pencil } from "lucide-react";
import { formatDate } from "../core/domain/dates.ts";
import { formatBRL } from "../core/domain/money.ts";
import type { ExpectedRevenueView } from "../core/use-cases/other-revenues.ts";
import type { OtherRevenueDialogs } from "./other-revenue-dialogs.tsx";
import { Button } from "./ui/button.tsx";

/**
 * Other revenue still to arrive, the earliest expected first, with "Recebi"
 * and the edit button. What is past its date says so.
 *
 * Example: `<ExpectedRevenueList items={expected.items} actions={revenueDialogs} />`.
 */
export function ExpectedRevenueList({
	items,
	actions,
}: {
	items: ExpectedRevenueView[];
	actions: Pick<OtherRevenueDialogs, "edit" | "receive">;
}) {
	return (
		<ul className="divide-y rounded-lg border">
			{items.map((item) => (
				<li
					key={item.id}
					className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3"
				>
					<div className="flex min-w-0 flex-1 basis-48 flex-col gap-0.5">
						<span className="font-medium break-words">{item.payerName}</span>
						{item.description ? (
							<span
								className="line-clamp-2 text-sm break-words text-muted-foreground"
								title={item.description}
							>
								{item.description}
							</span>
						) : null}
						<ExpectedWhen item={item} />
					</div>
					<div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-1">
						<span className="mr-1 font-medium tabular-nums">
							{formatBRL(item.amountCents)}
						</span>
						<Button
							size="sm"
							variant="outline"
							onClick={() => actions.receive(item)}
							aria-label={`Recebi ${formatBRL(item.amountCents)} de ${item.payerName}`}
						>
							<Check aria-hidden="true" />
							Recebi
						</Button>
						<Button
							size="icon"
							variant="ghost"
							onClick={() => actions.edit(item)}
							aria-label={`Editar ${formatBRL(item.amountCents)} a receber de ${item.payerName}`}
						>
							<Pencil aria-hidden="true" />
						</Button>
					</div>
				</li>
			))}
		</ul>
	);
}

function ExpectedWhen({ item }: { item: ExpectedRevenueView }) {
	const when = formatDate(item.expectedDate);
	return item.overdue ? (
		<span className="text-sm font-medium text-urgency-overdue">
			Atrasado, previsto para {when}
		</span>
	) : (
		<span className="text-sm text-muted-foreground">Previsto para {when}</span>
	);
}
