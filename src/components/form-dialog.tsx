import { type FormEvent, type ReactNode, useState } from "react";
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
 */
export type SubmitOutcome = "done" | "stay" | { error: string };

/** A dialog holding one form, with pending state and error message handled. */
export function FormDialog({
	open,
	onOpenChange,
	title,
	description,
	submitLabel = "Salvar",
	onSubmit,
	children,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title: string;
	description?: ReactNode;
	submitLabel?: string;
	onSubmit: (form: FormData) => Promise<SubmitOutcome>;
	/** The fields. They are unmounted when the dialog closes. */
	children: ReactNode;
}) {
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<string | null>(null);

	function changeOpen(next: boolean) {
		if (pending) return;
		setError(null);
		onOpenChange(next);
	}

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		setPending(true);
		setError(null);
		try {
			const outcome = await onSubmit(form);
			if (outcome === "done") onOpenChange(false);
			else if (outcome !== "stay") setError(outcome.error);
		} catch {
			setError("Não foi possível salvar. Tente de novo.");
		} finally {
			setPending(false);
		}
	}

	return (
		<Dialog open={open} onOpenChange={changeOpen}>
			<DialogContent className="max-h-[90dvh] overflow-y-auto">
				<form className="flex flex-col gap-4" onSubmit={handleSubmit}>
					<DialogHeader>
						<DialogTitle>{title}</DialogTitle>
						<DialogDescription>{description ?? ""}</DialogDescription>
					</DialogHeader>
					{children}
					{error ? (
						<p role="alert" className="text-sm text-destructive">
							{error}
						</p>
					) : null}
					<DialogFooter>
						<Button
							type="button"
							variant="outline"
							disabled={pending}
							onClick={() => changeOpen(false)}
						>
							Cancelar
						</Button>
						<Button type="submit" disabled={pending}>
							{pending ? "Salvando…" : submitLabel}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
