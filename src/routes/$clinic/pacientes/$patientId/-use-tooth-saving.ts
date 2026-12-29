import { useRouter } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { SAVE_FAILED } from "../../../../components/use-one-tap.ts";
import { inTime, NO_ANSWER } from "../../../../lib/in-time.ts";
import { failureText } from "../../../../lib/session-gate.ts";
import { toast } from "../../../../lib/toasts.ts";
import type { ActionResult } from "../../../../server/action.ts";

export interface ToothSaving {
	pending: boolean;
	/** Runs one change at a time; what it answered once saved and on the screen, or null. */
	run: <T>(
		change: () => Promise<ActionResult<T>>,
		message: string,
	) => Promise<{ value: T } | null>;
}

/** Mark after mark: one short notice at a time, off what is tapped next. */
const TOAST = { duration: 2000 };

/** Titles the focus goes to when the button that was tapped leaves the screen. */
export const ODONTOGRAM_TITLE = "odontogram-title";
export const TOOTH_TITLE = "tooth-title";

function keepFocus(): void {
	const active = document.activeElement;
	// A button folded away (`display: none`) keeps the focus for a while. A tooth
	// is an element of the drawing, not an HTML one.
	const isShown = active !== null && active.getClientRects().length > 0;
	if (isShown && active !== document.body) return;
	const title =
		document.getElementById(TOOTH_TITLE) ?? document.getElementById(ODONTOGRAM_TITLE);
	title?.focus({ preventScroll: true });
}

/**
 * Saves what is tapped on the odontogram. A refusal is said in a toast, near
 * wherever the finger is, and brings in what changed elsewhere.
 */
export function useToothSaving(): ToothSaving {
	const router = useRouter();
	const [pending, setPending] = useState(false);
	/** Set synchronously: two taps in the same tick must not save twice. */
	const running = useRef(false);

	const lastToast = useRef<string | null>(null);

	async function run<T>(change: () => Promise<ActionResult<T>>, message: string) {
		if (running.current) return null;
		running.current = true;
		setPending(true);
		// "Marcação registrada." of the mark before must not read as this one.
		if (lastToast.current !== null) toast.dismiss(lastToast.current);
		try {
			const result = await inTime(change());
			if (result === "timeout") {
				toast.error(NO_ANSWER);
				return null;
			}
			if (!result.ok) {
				toast.error(result.message);
				await router.invalidate({ sync: true });
				return null;
			}
			await router.invalidate({ sync: true });
			lastToast.current = toast.success(message, TOAST);
			// Two frames: the caller may still take the button that was tapped away.
			requestAnimationFrame(() => requestAnimationFrame(keepFocus));
			return { value: result.value };
		} catch (error) {
			toast.error(failureText(error, SAVE_FAILED));
			return null;
		} finally {
			running.current = false;
			setPending(false);
		}
	}

	return { pending, run };
}
