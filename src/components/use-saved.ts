import { useRouter } from "@tanstack/react-router";
import { useCallback } from "react";
import { toast } from "sonner";

/**
 * What every dialog does after a change was saved: reload what the screen
 * shows and then say so. The promise settles when the fresh data is in.
 *
 * Example: `const saved = useSaved(); await saved("Recebimento registrado.")`.
 */
export function useSaved(): (message: string) => Promise<void> {
	const router = useRouter();
	return useCallback(
		async (message: string) => {
			// The toast comes once the screen shows the fresh data: it means "done".
			// `sync`: without it the page's own loaders are still running here.
			await router.invalidate({ sync: true });
			toast.success(message);
		},
		[router],
	);
}
