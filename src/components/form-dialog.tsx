import { useRouter } from "@tanstack/react-router";
import { type FormEvent, type ReactNode, useRef, useState } from "react";
import { Button } from "./ui/button.tsx";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "./ui/dialog.tsx";

/**
 * What a submit handler answers: "done" closes the dialog, "stay" keeps it
 * open (the handler changed what is shown), and an error is displayed.
 * `conflict` marks the error of an edit made over an old copy of the record:
 * the dialog then offers to reload.
 */
export type SubmitOutcome = "done" | "stay" | { error: string; conflict?: boolean };

/**
 * The outcome for a server answer that is not ok.
 *
 * Example: `if (!result.ok) return failureOf(result)`.
 */
export function failureOf(result: { message: string; code?: string }): SubmitOutcome {
	return { error: result.message, conflict: result.code === "conflict" };
}

interface FormDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title: string;
	description?: ReactNode;
	submitLabel?: string;
	/** On the submit button while the handler runs. */
	pendingLabel?: string;
	/** Shown when the handler throws (network down, server error). */
	failureMessage?: string;
	/** Hides the submit button: the dialog only informs (see `NoticeDialog`). */
	hideSubmit?: boolean;
	cancelLabel?: string;
	onSubmit: (form: FormData) => Promise<SubmitOutcome>;
	/** The fields. They are unmounted when the dialog closes. */
	children: ReactNode;
}

/**
 * A dialog holding one form, with pending state and error message handled.
 * Once something was typed, a tap outside, Escape or the close button asks
 * "Descartar alterações?" instead of throwing the form away; "Cancelar" is an
 * explicit choice and closes at once. A second submit while the first is
 * running is ignored.
 */
export function FormDialog({
	open,
	onOpenChange,
	title,
	description,
	submitLabel = "Salvar",
	pendingLabel = "Salvando…",
	failureMessage = "Não foi possível salvar. Tente de novo.",
	hideSubmit = false,
	cancelLabel = "Cancelar",
	onSubmit,
	children,
}: FormDialogProps) {
	const router = useRouter();
	const [pending, setPending] = useState(false);
	/** Set synchronously: two taps in the same tick must not submit twice. */
	const submitting = useRef(false);
	const [failure, setFailure] = useState<{ error: string; conflict?: boolean } | null>(
		null,
	);
	const [dirty, setDirty] = useState(false);
	const [askingDiscard, setAskingDiscard] = useState(false);

	function close() {
		setFailure(null);
		setDirty(false);
		setAskingDiscard(false);
		onOpenChange(false);
	}

	/** Radix asks to close on Escape, a tap outside and the close button. */
	function changeOpen(next: boolean) {
		if (pending) return;
		if (next) return onOpenChange(true);
		if (dirty) return setAskingDiscard(true);
		close();
	}

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		// A dialog nested in this one bubbles its submit up to here.
		if (event.target !== event.currentTarget) return;
		if (submitting.current) return;
		submitting.current = true;
		const form = new FormData(event.currentTarget);
		setPending(true);
		setFailure(null);
		try {
			const outcome = await onSubmit(form);
			if (outcome === "done") close();
			else if (outcome !== "stay") setFailure(outcome);
		} catch {
			setFailure({ error: failureMessage });
		} finally {
			submitting.current = false;
			setPending(false);
		}
	}

	async function reload() {
		await router.invalidate();
		close();
	}

	return (
		<Dialog open={open} onOpenChange={changeOpen}>
			<DialogContent className="max-h-[90dvh] overflow-y-auto">
				<form
					className="flex flex-col gap-4"
					onSubmit={handleSubmit}
					onChange={() => setDirty(true)}
				>
					<DialogHeader>
						<DialogTitle className="break-words">{title}</DialogTitle>
						<DialogDescription className="break-words">
							{description ?? ""}
						</DialogDescription>
					</DialogHeader>
					{children}
					{failure ? (
						<div role="alert" className="flex flex-col items-start gap-2">
							<p className="text-sm text-destructive">{failure.error}</p>
							{failure.conflict ? (
								<Button type="button" size="sm" variant="outline" onClick={reload}>
									Recarregar
								</Button>
							) : null}
						</div>
					) : null}
					{askingDiscard ? (
						<DiscardQuestion onKeep={() => setAskingDiscard(false)} onDiscard={close} />
					) : (
						<DialogFooter>
							<Button
								type="button"
								variant="outline"
								disabled={pending}
								onClick={close}
							>
								{cancelLabel}
							</Button>
							{hideSubmit ? null : (
								<Button type="submit" disabled={pending}>
									{pending ? pendingLabel : submitLabel}
								</Button>
							)}
						</DialogFooter>
					)}
				</form>
			</DialogContent>
		</Dialog>
	);
}

function DiscardQuestion({
	onKeep,
	onDiscard,
}: {
	onKeep: () => void;
	onDiscard: () => void;
}) {
	return (
		<div
			role="alertdialog"
			aria-label="Descartar alterações?"
			className="flex flex-col gap-3 rounded-md border border-amber-500/50 p-3"
		>
			<p className="text-sm font-medium">Descartar alterações?</p>
			<DialogFooter>
				<Button type="button" variant="outline" onClick={onKeep} autoFocus>
					Continuar editando
				</Button>
				<Button type="button" variant="destructive" onClick={onDiscard}>
					Descartar
				</Button>
			</DialogFooter>
		</div>
	);
}
