import { Link } from "@tanstack/react-router";
import { Check, Pencil, Trash2 } from "lucide-react";
import { formatDate } from "../core/domain/dates.ts";
import { invoiceTaxCents } from "../core/domain/invoice.ts";
import { formatBRL } from "../core/domain/money.ts";
import type { InvoiceListItem, InvoiceSource } from "../core/ports/index.ts";
import type { PendingInvoiceView } from "../core/use-cases/invoices.ts";
import { recordMark } from "../lib/keep-place.ts";
import type { InvoiceDialogs } from "./invoice-dialogs.tsx";
import { Button } from "./ui/button.tsx";

const ROW = "flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3";

/** The appointment or the other revenue an invoice is of. */
export function invoicedRecordId(source: InvoiceSource): string {
	return source.of === "appointment" ? source.appointmentId : source.revenueId;
}

/** Who it is for: a link to the appointment, or the payer, which has no page. */
function Who({
	clinic,
	source,
	who,
}: {
	clinic: string;
	source: InvoiceSource;
	who: string;
}) {
	if (source.of === "other")
		return <span className="font-medium break-words">{who}</span>;
	return (
		<Link
			to="/$clinic/atendimentos/$appointmentId"
			params={{ clinic, appointmentId: source.appointmentId }}
			preload={false}
			className="font-medium break-words underline-offset-4 hover:underline"
		>
			{who}
		</Link>
	);
}

/**
 * Invoices issued, with their tax and the edit and delete buttons. `showWho`
 * adds who and what each is for (left out on the appointment's own page).
 *
 * Example: `<InvoiceList clinic={clinic} invoices={invoices} actions={dialogs} />`.
 */
export function InvoiceList({
	clinic,
	invoices,
	actions,
	showWho = false,
}: {
	clinic: string;
	invoices: InvoiceListItem[];
	actions: Pick<InvoiceDialogs, "edit" | "remove">;
	showWho?: boolean;
}) {
	return (
		<ul className="divide-y rounded-lg border">
			{invoices.map((invoice) => {
				const label = `nota de ${formatBRL(invoice.amountCents)} de ${formatDate(invoice.issueDate)}`;
				const issued = [
					`Emitida em ${formatDate(invoice.issueDate)}`,
					invoice.number ? `nº ${invoice.number}` : null,
					showWho ? invoice.what : null,
				];
				return (
					<li key={invoice.id} className={ROW}>
						<div className="flex min-w-0 flex-1 basis-48 flex-col gap-0.5">
							{showWho ? (
								<Who clinic={clinic} source={invoice.source} who={invoice.who} />
							) : null}
							<span
								className={
									showWho
										? "line-clamp-3 text-sm break-words text-muted-foreground"
										: "font-medium break-words"
								}
							>
								{issued.filter(Boolean).join(" · ")}
							</span>
							<span className="text-sm text-muted-foreground tabular-nums">
								Imposto {formatBRL(invoiceTaxCents(invoice))}
							</span>
						</div>
						<div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-1">
							<span className="font-medium tabular-nums">
								{formatBRL(invoice.amountCents)}
							</span>
							<Button
								variant="ghost"
								size="icon"
								aria-label={`Editar ${label}`}
								onClick={() => actions.edit(invoice)}
							>
								<Pencil aria-hidden="true" />
							</Button>
							<Button
								variant="ghost"
								size="icon"
								aria-label={`Excluir ${label}`}
								onClick={() => actions.remove(invoice)}
							>
								<Trash2 aria-hidden="true" />
							</Button>
						</div>
					</li>
				);
			})}
		</ul>
	);
}

/** How many rows a folded `PendingInvoiceList` keeps on a phone (see `FOLDED`). */
export const FOLDED_ROWS = 3;

/** On the screen only: paper is as narrow as a phone, and has no "Ver todas". */
const FOLDED =
	"not-print:max-md:[&>li:nth-child(3)]:border-b-0 not-print:max-md:[&>li:nth-child(n+4)]:hidden";

/** The day it happened, or the one the money is expected on. */
function dateOf({ date, isExpected }: PendingInvoiceView): string {
	return isExpected ? `Previsto para ${formatDate(date)}` : formatDate(date);
}

/**
 * "Notas a emitir": who, what and how much is missing, with the one tap
 * "Emitida hoje" and the form for another date or amount.
 *
 * Example: `<PendingInvoiceList clinic={clinic} items={pending.items} actions={dialogs} />`.
 */
export function PendingInvoiceList({
	clinic,
	items,
	actions,
	isFolded = false,
}: {
	clinic: string;
	items: PendingInvoiceView[];
	/** On a phone, only the first `FOLDED_ROWS`; other screens show them all. */
	isFolded?: boolean;
	actions: Pick<InvoiceDialogs, "add" | "issueToday" | "issuing">;
}) {
	return (
		<ul className={`divide-y rounded-lg border ${isFolded ? FOLDED : ""}`}>
			{items.map((item) => {
				const { source, who, what, missingCents, amountCents } = item;
				const missing = formatBRL(missingCents);
				const target = { source, who, missingCents };
				return (
					<li
						key={invoicedRecordId(source)}
						{...recordMark(invoicedRecordId(source))}
						className={ROW}
					>
						<div className="flex min-w-0 flex-1 basis-48 flex-col gap-0.5">
							<Who clinic={clinic} source={source} who={who} />
							<span className="line-clamp-3 text-sm break-words text-muted-foreground">
								{[dateOf(item), what].filter(Boolean).join(" · ")}
							</span>
							{missingCents < amountCents ? (
								<span className="text-sm text-muted-foreground tabular-nums">
									falta emitir de {formatBRL(amountCents)}
								</span>
							) : null}
						</div>
						<div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-1">
							<span className="mr-1 font-medium tabular-nums">{missing}</span>
							{/* Together on the next line when the amount leaves no room. */}
							<span className="flex items-center gap-1">
								<Button
									size="sm"
									variant="outline"
									// Not `disabled`: it would drop the focus, which may be on it.
									aria-disabled={actions.issuing}
									className="aria-disabled:opacity-50"
									onClick={() => void actions.issueToday(target)}
									aria-label={`Emitida hoje: nota de ${missing} para ${who}`}
								>
									<Check aria-hidden="true" />
									Emitida hoje
								</Button>
								<Button
									size="sm"
									variant="ghost"
									// Narrow, for the amount to fit beside the two at 360 px.
									className="px-2"
									onClick={() => actions.add(target)}
									aria-label={`Outra data ou valor: nota de ${missing} para ${who}`}
								>
									Outra data
								</Button>
							</span>
						</div>
					</li>
				);
			})}
		</ul>
	);
}
