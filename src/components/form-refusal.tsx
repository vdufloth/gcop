import type { ReactNode } from "react";
import { Button } from "./ui/button.tsx";
import type { RefusalState } from "./use-refusal.ts";

/**
 * The form's own message after a save that was refused, with "Recarregar"
 * when the record changed elsewhere. While the next attempt is on its way it
 * stays, faded; the new answer is announced even when it is the same.
 *
 * Example: `<FormRefusal refusal={refusal} pending={pending} onReload={reload} />`.
 */
export function FormRefusal({
	refusal: { message, messageRef },
	pending,
	onReload,
	conflictNote,
}: {
	refusal: Pick<RefusalState, "message" | "messageRef">;
	pending: boolean;
	/** Offered on a conflict. */
	onReload?: () => void;
	/** Said on a conflict, before the button. */
	conflictNote?: ReactNode;
}) {
	if (message === null) return null;
	return (
		<div
			key={message.attempt}
			ref={messageRef}
			role="alert"
			tabIndex={-1}
			className={`flex flex-col items-start gap-2 outline-none ${pending ? "opacity-60" : ""}`}
		>
			<p className="text-sm wrap-anywhere text-destructive">{message.text}</p>
			{message.conflict && conflictNote ? (
				<p className="text-sm">{conflictNote}</p>
			) : null}
			{message.conflict && onReload ? (
				<Button
					type="button"
					size="sm"
					variant="outline"
					// A save on its way must not have the form replaced under it.
					aria-disabled={pending}
					onClick={() => (pending ? undefined : onReload())}
				>
					Recarregar
				</Button>
			) : null}
		</div>
	);
}
