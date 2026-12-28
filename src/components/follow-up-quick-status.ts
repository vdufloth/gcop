import { useRouter } from "@tanstack/react-router";
import { useRef, useState } from "react";
import {
	FOLLOW_UP_STATUS_LABELS,
	type FollowUpStatus,
} from "../core/domain/follow-up.ts";
import type { FollowUpView } from "../core/use-cases/follow-ups.ts";
import { focusRecord, keepPlace } from "../lib/keep-place.ts";
import { failureText } from "../lib/session-gate.ts";
import { toast } from "../lib/toasts.ts";
import { saveFollowUp } from "../server/follow-ups.functions.ts";
import { SAVE_FAILED } from "./use-one-tap.ts";
import { useSaved } from "./use-saved.ts";

export interface QuickStatus {
	/** The follow-ups whose one-tap change is on its way: their buttons wait. */
	pendingIds: ReadonlySet<string>;
	/** Saves the new status; answers whether it was saved. */
	change: (followUp: FollowUpView, status: FollowUpStatus) => Promise<boolean>;
}

/**
 * The one-tap status change of a listed follow-up: saves through the normal
 * versioned update, reloads the screen and says what happened, with "Desfazer"
 * on the toast (which puts the previous status back, also versioned). Each row
 * waits on its own: a tap on another row while one is saving goes through,
 * a second tap on the same row does not.
 *
 * Example: `const quick = useQuickStatus(clinic); await quick.change(followUp, "dropped")`.
 */
export function useQuickStatus(clinic: string): QuickStatus {
	const router = useRouter();
	const saved = useSaved();
	const [pendingIds, setPendingIds] = useState<ReadonlySet<string>>(new Set());
	/** Set synchronously: two taps in the same tick must not send two changes. */
	const sending = useRef(new Set<string>());

	function mark(id: string, pending: boolean) {
		if (pending) sending.current.add(id);
		else sending.current.delete(id);
		setPendingIds(new Set(sending.current));
	}

	/** Writes `status` over the follow-up as it is at `version`. */
	async function write(
		followUp: FollowUpView,
		version: number,
		status: FollowUpStatus,
	): Promise<boolean> {
		const { id, dueDate, notes } = followUp;
		const input = { id, version, dueDate, notes, status };
		const result = await saveFollowUp({ data: { clinicSlug: clinic, input } });
		if (result.ok) return true;
		toast.error(result.message);
		// Someone else changed it: show what is there now.
		if (result.code === "conflict") await router.invalidate();
		return false;
	}

	/** Runs one write for a row, with the row marked as waiting meanwhile. */
	async function guarded(id: string, work: () => Promise<boolean>): Promise<boolean> {
		if (sending.current.has(id)) return false;
		mark(id, true);
		const release = keepPlace();
		try {
			return await work();
		} catch (error) {
			toast.error(failureText(error, SAVE_FAILED));
			return false;
		} finally {
			mark(id, false);
			release();
		}
	}

	/** Puts back the status the follow-up had before the one-tap change. */
	async function undo(followUp: FollowUpView): Promise<void> {
		await guarded(followUp.id, async () => {
			if (!(await write(followUp, followUp.version + 1, followUp.status))) return false;
			await saved(
				`Desfeito: retorno de volta a “${FOLLOW_UP_STATUS_LABELS[followUp.status]}”.`,
			);
			return true;
		});
		// Undone or not: the notice that had the focus is gone.
		focusRecord(followUp.id);
	}

	function change(followUp: FollowUpView, status: FollowUpStatus): Promise<boolean> {
		return guarded(followUp.id, async () => {
			if (!(await write(followUp, followUp.version, status))) return false;
			toast.dismissUndo(followUp.id);
			await router.invalidate({ sync: true });
			toast.success(`Retorno marcado como “${FOLLOW_UP_STATUS_LABELS[status]}”.`, {
				undoes: followUp.id,
				action: { label: "Desfazer", onClick: () => void undo(followUp) },
			});
			return true;
		});
	}

	return { pendingIds, change };
}
