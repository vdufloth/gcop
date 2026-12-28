import { useRef } from "react";
import { EmptyState } from "../../../components/empty-state.tsx";
import type { InvoiceDialogs } from "../../../components/invoice-dialogs.tsx";
import {
	FOLDED_ROWS,
	invoicedRecordId,
	PendingInvoiceList,
} from "../../../components/invoice-list.tsx";
import { LoadMore } from "../../../components/load-more.tsx";
import { useProgressiveRows } from "../../../components/progressive-rows.ts";
import { Section } from "../../../components/section.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { useEntryState } from "../../../components/use-entry-memory.ts";
import { formatBRL } from "../../../core/domain/money.ts";
import { counted } from "../../../core/domain/text.ts";
import type { PendingInvoices as Pending } from "../../../core/use-cases/invoices.ts";
import { afterRender, focusRecord } from "../../../lib/keep-place.ts";

/**
 * "Notas a emitir", of any month. On a phone it starts with the oldest few and
 * "Ver todas (N)", so the month and its totals are not below the whole list;
 * "back" finds it open again. Wider screens always show all of it. The fold is
 * CSS only: the server does not know the width.
 *
 * Example: `<PendingInvoices clinic={clinic} pending={pending} actions={dialogs} />`.
 */
export function PendingInvoices({
	clinic,
	pending: { items, missingCents },
	actions,
}: {
	clinic: string;
	pending: Pending;
	actions: InvoiceDialogs;
}) {
	const rows = useProgressiveRows(items, "pending", "pending");
	const [isOpen, setIsOpen] = useEntryState("pendingOpen", false);
	const toggle = useRef<HTMLButtonElement>(null);
	const firstHidden = items[FOLDED_ROWS];
	const isFolded = !isOpen && firstHidden !== undefined;

	function change() {
		setIsOpen(!isOpen);
		// Opened, the new rows come next; closed, this button went up with the list.
		if (!isOpen && firstHidden) focusRecord(invoicedRecordId(firstHidden.source));
		else afterRender(() => toggle.current?.scrollIntoView({ block: "center" }));
	}

	return (
		<Section
			title="Notas a emitir"
			note={
				items.length > 0
					? `${counted(items.length, "nota", "notas")}, ${formatBRL(missingCents)}, de qualquer mês.`
					: undefined
			}
		>
			{items.length === 0 ? (
				<EmptyState title="Nenhuma nota a emitir." />
			) : (
				<PendingInvoiceList
					clinic={clinic}
					items={rows.visible}
					actions={actions}
					isFolded={isFolded}
				/>
			)}
			{rows.hasMore ? (
				<LoadMore
					shownText={`Mostrando ${rows.shown} de ${counted(rows.total, "nota", "notas")}.`}
					onLoadMore={rows.showMore}
					className={isFolded ? "max-md:hidden" : ""}
				/>
			) : null}
			{firstHidden ? (
				<Button
					ref={toggle}
					type="button"
					variant="outline"
					className="md:hidden print:hidden"
					aria-expanded={isOpen}
					onClick={change}
				>
					{isOpen ? "Ver menos" : `Ver todas (${items.length})`}
				</Button>
			) : null}
		</Section>
	);
}
