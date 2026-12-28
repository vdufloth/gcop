/** The fields a form dialog can start in (not the hidden ones, not disabled). */
const FIELDS =
	'input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled)';

/** The button a dialog with nothing to fill starts on: its "Cancelar" or "Fechar". */
export const SAFE_ACTION_ATTRIBUTE = "data-dialog-safe-action";

/** The field a dialog starts in, when it is not its first (that one is already filled). */
export const DIALOG_START_ATTRIBUTE = "data-dialog-start";

/**
 * Where focus goes when a form dialog opens (instead of Radix's first
 * tabbable element, the X):
 *
 * - a dialog with fields starts in the first one (or the marked one), so typing can begin;
 *   on a touch screen it starts on the dialog itself, so the keyboard does not
 *   slide over the form before the person has read it;
 * - a dialog with nothing to fill (a confirmation, a notice) starts on its
 *   safest action, "Cancelar" or "Fechar": Enter there never deletes anything.
 *
 * Example: `onOpenAutoFocus={(e) => { e.preventDefault(); focusDialogStart(e.target as HTMLElement); }}`.
 */
export function focusDialogStart(content: HTMLElement): void {
	const field =
		content.querySelector<HTMLElement>(`[${DIALOG_START_ATTRIBUTE}]`) ??
		content.querySelector<HTMLElement>(FIELDS);
	if (field === null) {
		const safe = content.querySelector<HTMLElement>(`[${SAFE_ACTION_ATTRIBUTE}]`);
		(safe ?? content).focus();
		return;
	}
	if (window.matchMedia("(pointer: coarse)").matches) content.focus();
	else field.focus();
}
