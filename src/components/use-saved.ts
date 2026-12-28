import { useRouter } from "@tanstack/react-router";
import { useCallback } from "react";
import { toast } from "../lib/toasts.ts";
import { type Elsewhere, messageElsewhere } from "./saved-elsewhere.ts";

/** Says a record was saved, and in which month when the screen shows another. */
export function toastSaved(message: string, where?: Elsewhere): void {
	if (!where) return void toast.success(message);
	toast.success(messageElsewhere(message, where), {
		action: { label: "Ver o mês", onClick: where.open },
	});
}

/**
 * What every dialog does after a change was saved: reload what the screen
 * shows and then say so. The promise settles when the fresh data is in. `where`:
 * the record went to a month that is not on the screen (`elsewhere`).
 *
 * Example: `const saved = useSaved(); await saved("Recebimento registrado.")`.
 */
export function useSaved(): (message: string, where?: Elsewhere) => Promise<void> {
	const router = useRouter();
	return useCallback(
		async (message, where) => {
			// The toast comes once the screen shows the fresh data: it means "done".
			// `sync`: without it the page's own loaders are still running here.
			await router.invalidate({ sync: true });
			toastSaved(message, where);
		},
		[router],
	);
}
