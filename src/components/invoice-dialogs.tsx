import { useRouter } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { formatDate } from "../core/domain/dates.ts";
import { newId } from "../core/domain/id.ts";
import { formatBRL } from "../core/domain/money.ts";
import type { InvoiceListItem, InvoiceSource } from "../core/ports/index.ts";
import { focusRecord, keepPlace } from "../lib/keep-place.ts";
import { failureText } from "../lib/session-gate.ts";
import { toast } from "../lib/toasts.ts";
import { addInvoice, removeInvoice } from "../server/invoices.functions.ts";
import { ConfirmDialog } from "./confirm-dialog.tsx";
import { failureOf, type SubmitOutcome } from "./form-dialog.tsx";
import { InvoiceDialog, type InvoiceTarget } from "./invoice-dialog.tsx";
import { invoicedRecordId } from "./invoice-list.tsx";
import { elsewhere, type ListedMonth } from "./saved-elsewhere.ts";
import { useClinicOptions } from "./use-clinic.ts";
import { useSaved } from "./use-saved.ts";

/**
 * How long "Emitida hoje" stays off after the list reloads: the next row slides
 * under the finger, and a double tap would issue that patient's invoice too.
 */
const DOUBLE_TAP_MS = 1000;

/** Of an invoice nobody edited since it was issued. */
const FIRST_VERSION = 1;

const UNDO_FAILED = "Não foi possível desfazer. Tente de novo.";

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
 * `listed`: the month of invoices the screen lists, when it lists only one.
 *
 * Example: `const invoices = useInvoiceDialogs(clinic)`, then
 * `invoices.add(target)` and `{invoices.dialogs}`.
 */
export function useInvoiceDialogs(
	clinic: string,
	{ listed }: { listed?: ListedMonth } = {},
): InvoiceDialogs {
	const reload = useSaved();
	const router = useRouter();
	const { today } = useClinicOptions();
	const [open, setOpen] = useState<Open>(null);
	const [issuing, setIssuing] = useState(false);
	const close = () => setOpen(null);

	/** With `version`, only if it is still that one. */
	async function removeById(id: string, version?: number): Promise<SubmitOutcome> {
		const result = await removeInvoice({
			data: { clinicSlug: clinic, input: { id, version } },
		});
		if (!result.ok) return failureOf(result);
		toast.dismissUndo(id);
		await reload("Nota fiscal excluída.");
		return "done";
	}

	async function undo(id: string, source: InvoiceSource) {
		try {
			const outcome = await removeById(id, FIRST_VERSION);
			if (typeof outcome === "object") {
				toast.error(outcome.error ?? UNDO_FAILED);
				// Someone else changed it: show what is there now.
				await router.invalidate({ sync: true });
			}
		} catch (error) {
			toast.error(failureText(error, UNDO_FAILED));
		} finally {
			focusRecord(invoicedRecordId(source));
		}
	}

	async function issueToday({ source, who, missingCents }: InvoiceTarget) {
		if (issuing) return;
		setIssuing(true);
		const release = keepPlace();
		const id = newId();
		const input = {
			id,
			source,
			issueDate: today,
			amountCents: missingCents,
			seenMissingCents: missingCents,
		};
		try {
			const result = await addInvoice({ data: { clinicSlug: clinic, input } });
			await router.invalidate({ sync: true });
			if (!result.ok) return void toast.error(result.message);
			const said = `Nota de ${formatBRL(missingCents)} para ${who}, emitida hoje.`;
			toast.success(said, {
				undoes: id,
				action: { label: "Desfazer", onClick: () => void undo(id, source) },
			});
		} catch (error) {
			// The answer may have been lost after saving: the list says which it was.
			const unsure =
				"Não foi possível confirmar a nota. Confira se ela já saiu da lista.";
			toast.error(failureText(error, unsure));
			await router.invalidate({ sync: true }).catch(() => undefined);
		} finally {
			release();
			setTimeout(() => setIssuing(false), DOUBLE_TAP_MS);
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
					onSaved={(message, date) => {
						if (open.kind === "edit") toast.dismissUndo(open.invoice.id);
						return reload(message, elsewhere(date, listed));
					}}
				/>
			) : null}
			<ConfirmDialog
				open={deleting !== null}
				onOpenChange={(next) => {
					if (!next) close();
				}}
				title="Excluir nota fiscal?"
				destructive
				description={
					deleting
						? `Nota de ${deleting.who}, ${formatBRL(deleting.amountCents)}, emitida em ${formatDate(deleting.issueDate)}. Sai do faturamento e do imposto do mês. A nota emitida na prefeitura não é cancelada.`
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
