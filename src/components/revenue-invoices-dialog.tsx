import { useEffect, useState } from "react";
import { invoiceTotals, missingInvoiceCents } from "../core/domain/invoice.ts";
import { type Cents, formatBRL } from "../core/domain/money.ts";
import type { InvoiceListItem, InvoiceSource } from "../core/ports/index.ts";
import { getInvoicesOf } from "../server/invoices.functions.ts";
import { FormDialog } from "./form-dialog.tsx";
import type { InvoiceDialogs } from "./invoice-dialogs.tsx";
import { InvoiceList } from "./invoice-list.tsx";
import { Button } from "./ui/button.tsx";

/**
 * The invoices of one other revenue, which has no page of its own: the list,
 * and the way to register, edit or delete one (each in its own dialog, after
 * this one closes). Mount it only while it is open.
 */
export function RevenueInvoicesDialog({
	clinic,
	revenue,
	actions,
	onClose,
}: {
	clinic: string;
	revenue: { id: string; payerName: string; hasInvoice: boolean; amountCents: Cents };
	actions: Pick<InvoiceDialogs, "add" | "edit" | "remove">;
	onClose: () => void;
}) {
	const [invoices, setInvoices] = useState<InvoiceListItem[] | null>(null);
	const [failed, setFailed] = useState(false);
	const { id: revenueId } = revenue;

	useEffect(() => {
		let current = true;
		const input = { of: "other" as const, revenueId };
		getInvoicesOf({ data: { clinicSlug: clinic, input } }).then(
			(found) => {
				if (current) setInvoices(found);
			},
			() => {
				if (current) setFailed(true);
			},
		);
		return () => {
			current = false;
		};
	}, [clinic, revenueId]);

	const leave = (open: () => void) => {
		onClose();
		open();
	};
	const source: InvoiceSource = { of: "other", revenueId };
	const { invoicedCents } = invoiceTotals(invoices ?? []);
	const missingCents = missingInvoiceCents(revenue, invoicedCents);
	const excessCents = invoicedCents - revenue.amountCents;

	return (
		<FormDialog
			open
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
			title="Notas fiscais"
			description={revenue.payerName}
			hideSubmit
			cancelLabel="Fechar"
			onSubmit={async () => "done"}
		>
			{failed ? (
				<p role="alert" className="text-sm text-destructive">
					Não foi possível carregar as notas. Feche e tente de novo.
				</p>
			) : null}
			{invoices === null && !failed ? <p className="text-sm">Carregando…</p> : null}
			{invoices?.length === 0 ? (
				<p className="text-sm text-muted-foreground">Nenhuma nota registrada.</p>
			) : null}
			{invoices && invoices.length > 0 ? (
				<InvoiceList
					clinic={clinic}
					invoices={invoices}
					actions={{
						edit: (invoice) => leave(() => actions.edit(invoice)),
						remove: (invoice) => leave(() => actions.remove(invoice)),
					}}
				/>
			) : null}
			{invoices && missingCents > 0 ? (
				<p className="text-sm">Falta emitir {formatBRL(missingCents)}.</p>
			) : null}
			{excessCents > 0 ? (
				<p className="text-sm text-muted-foreground">
					As notas passam em {formatBRL(excessCents)} do valor deste registro.
				</p>
			) : null}
			{invoices && revenue.hasInvoice ? (
				<Button
					type="button"
					variant="outline"
					onClick={() =>
						leave(() => actions.add({ source, who: revenue.payerName, missingCents }))
					}
				>
					Registrar nota
				</Button>
			) : null}
		</FormDialog>
	);
}
