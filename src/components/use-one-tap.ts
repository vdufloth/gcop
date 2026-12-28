import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { failureText } from "../lib/session-gate.ts";
import type { ActionResult } from "../server/action.ts";

/** For a save that threw: nothing was answered. */
export const SAVE_FAILED = "Não foi possível salvar. Tente de novo.";

/**
 * Saves a change made with one tap (a switch of a list): reloads the screen
 * and says `done` in a toast, or says there why it was not saved.
 *
 * Example: `const save = useOneTap(); save(() => togglePayer({ data }), "Pagador desativado.")`.
 */
export function useOneTap(): (
	change: () => Promise<ActionResult<unknown>>,
	done: string,
) => Promise<void> {
	const router = useRouter();
	return async (change, done) => {
		try {
			const result = await change();
			if (!result.ok) return void toast.error(result.message);
			await router.invalidate();
			toast.success(done);
		} catch (error) {
			toast.error(failureText(error, SAVE_FAILED));
		}
	};
}
