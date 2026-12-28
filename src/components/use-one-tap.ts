import { useRouter } from "@tanstack/react-router";
import { keepPlace } from "../lib/keep-place.ts";
import { failureText } from "../lib/session-gate.ts";
import { toast } from "../lib/toasts.ts";
import type { ActionResult } from "../server/action.ts";

/** For a save that threw: nothing was answered. */
export const SAVE_FAILED = "Não foi possível salvar. Tente de novo.";

/**
 * Saves a change made with one tap (a switch of a list): reloads the screen
 * and says `done` in a toast (a text, or what makes it from the answer), or says
 * there why it was not saved. The focus stays near when the button leaves.
 *
 * Example: `const save = useOneTap(); save(() => togglePayer({ data }), "Pagador desativado.")`.
 */
export function useOneTap(): <T>(
	change: () => Promise<ActionResult<T>>,
	done: string | ((value: T) => string),
) => Promise<void> {
	const router = useRouter();
	return async (change, done) => {
		const release = keepPlace();
		try {
			const result = await change();
			if (!result.ok) return void toast.error(result.message);
			await router.invalidate({ sync: true });
			toast.success(typeof done === "string" ? done : done(result.value));
		} catch (error) {
			toast.error(failureText(error, SAVE_FAILED));
		} finally {
			release();
		}
	};
}
