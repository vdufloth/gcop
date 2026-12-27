import { useRouter } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import { formatDate } from "../core/domain/dates.ts";
import { newId } from "../core/domain/id.ts";
import { formatBRL } from "../core/domain/money.ts";
import type { InvoiceListItem } from "../core/ports/index.ts";
import { addInvoice, removeInvoice } from "../server/invoices.functions.ts";
import { ConfirmDialog } from "./confirm-dialog.tsx";
import { failureOf, type SubmitOutcome } from "./form-dialog.tsx";
import { InvoiceDialog, type InvoiceTarget } from "./invoice-dialog.tsx";
import { useClinicOptions } from "./use-clinic.ts";
import { useSaved } from "./use-saved.ts";

type Open =
	| { kind: "new"; target: InvoiceTarget }
	| { kind: "edit" | "delete"; invoice: InvoiceListItem }
	| null;

export interface InvoiceDialogs {
	add: (target: InvoiceTarget) => void;
	/** "Emitida hoje": registers what is missing, dated today, without a form. */
	issueToday: (target: InvoiceTarget) => Promise<void>;
	/** An `issueToday` is running. */
	issuing: boolean;
	edit: (invoice: InvoiceListItem) => void;
	remove: (invoice: InvoiceListItem) => void;
	/** Render this once in the screen. */
	dialogs: ReactNode;
}

/**
 * State and wiring of the invoice dialogs (new, edit, delete) and of the one
 * tap "Emitida hoje", which can be undone from its toast.
 *
 * Example: `const invoices = useInvoiceDialogs(clinic)`, then
 * `invoices.add(target)` and `{invoices.dialogs}`.
 */
export function useInvoiceDialogs(clinic: string): InvoiceDialogs {
	const reload = useSaved();
	const router = useRouter();
	const { today } = useClinicOptions();
	const [open, setOpen] = useState<Open>(null);
	const [issuing, setIssuing] = useState(false);
	const close = () => setOpen(null);

	async function removeById(id: string): Promise<SubmitOutcome> {
		const result = await removeInvoice({
			data: { clinicSlug: clinic, input: { id } },
		});
		if (!result.ok) return failureOf(result);
		await reload("Nota fiscal excluída.");
		return "done";
	}

	async function undo(id: string) {
		try {
			const outcome = await removeById(id);
			if (typeof outcome === "object") toast.error(outcome.error);
		} catch {
			toast.error("Não foi possível desfazer. Tente de novo.");
		}
	}

	async function issueToday({ source, who, missingCents }: InvoiceTarget) {
		if (issuing) return;
		setIssuing(true);
		const id = newId();
		const input = { id, source, issueDate: today, amountCents: missingCents };
		try {
			const result = await addInvoice({ data: { clinicSlug: clinic, input } });
			await router.invalidate({ sync: true });
			if (!result.ok) return void toast.error(result.message);
			toast.success(`Nota de ${formatBRL(missingCents)} para ${who}, emitida hoje.`, {
				action: { label: "Desfazer", onClick: () => void undo(id) },
			});
		} catch {
			toast.error("Não foi possível registrar a nota. Tente de novo.");
		} finally {
			setIssuing(false);
		}
	}

	const deleting = open?.kind === "delete" ? open.invoice : null;
	const dialogs = (
		<>
			{open?.kind === "new" || open?.kind === "edit" ? (
				<InvoiceDialog
					clinic={clinic}
					today={today}
					target={open.kind === "new" ? open.target : undefined}
					invoice={open.kind === "edit" ? open.invoice : undefined}
					onClose={close}
					onSaved={reload}
				/>
			) : null}
			<ConfirmDialog
				open={deleting !== null}
				onOpenChange={(next) => {
					if (!next) close();
				}}
				title="Excluir nota fiscal?"
				description={
					deleting
						? `${formatBRL(deleting.amountCents)}, emitida em ${formatDate(deleting.issueDate)}. Sai do faturamento e do imposto do mês. A nota emitida na prefeitura não é cancelada.`
						: undefined
				}
				confirmLabel="Excluir"
				pendingLabel="Excluindo…"
				onConfirm={async () => (deleting ? removeById(deleting.id) : "done")}
			/>
		</>
	);

	return {
		add: (target) => setOpen({ kind: "new", target }),
		issueToday,
		issuing,
		edit: (invoice) => setOpen({ kind: "edit", invoice }),
		remove: (invoice) => setOpen({ kind: "delete", invoice }),
		dialogs,
	};
}
