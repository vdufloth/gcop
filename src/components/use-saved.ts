import { useRouter } from "@tanstack/react-router";
import { useCallback } from "react";
import { toast } from "sonner";

/**
 * What every dialog does after a change was saved: say so and reload what the
 * screen shows. The promise settles when the fresh data is in.
 *
 * Example: `const saved = useSaved(); await saved("Recebimento registrado.")`.
 */
export function useSaved(): (message: string) => Promise<void> {
	const router = useRouter();
	return useCallback(
		async (message: string) => {
			toast.success(message);
			await router.invalidate();
		},
		[router],
	);
}
