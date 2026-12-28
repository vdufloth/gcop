/*
 * Whether something typed on this page would be lost by leaving it. Forms say
 * so while they hold typed text; the "sign in again" dialog asks before it
 * takes the person to the login page, and then tells the guards to let go.
 * Only questions are kept here, never what was typed.
 */

const sources = new Set<() => boolean>();
let discarded = false;

/**
 * Registers a form's answer to "is there something typed?"; the returned
 * function takes it back.
 *
 * Example: `useEffect(() => registerUnsaved(() => dirty), [dirty])`.
 */
export function registerUnsaved(isUnsaved: () => boolean): () => void {
	sources.add(isUnsaved);
	return () => {
		sources.delete(isUnsaved);
	};
}

/** Whether any form on the page holds something typed and not saved. */
export function hasUnsavedInput(): boolean {
	return !discarded && [...sources].some((isUnsaved) => isUnsaved());
}

/** The person chose to lose it: no guard asks again while the page goes away. */
export function discardUnsavedInput(): void {
	discarded = true;
}

/** Whether what was typed was given up (`discardUnsavedInput`). */
export function isInputDiscarded(): boolean {
	return discarded;
}
