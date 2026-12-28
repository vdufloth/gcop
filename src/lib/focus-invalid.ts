/**
 * After a save was refused: takes the person to the first field marked invalid
 * (`aria-invalid`, as a refused field and a text past its limit are), so the
 * problem is in sight on a phone even when it sits far up a long form. Answers
 * false when no field is marked: the message alone says what is wrong. Call it
 * once the marks are on the page (`useRefusal` does, in an effect).
 *
 * Example: `if (!focusFirstInvalid(form)) message.focus()`.
 */
export function focusFirstInvalid(form: HTMLElement | null): boolean {
	const field = form?.querySelector<HTMLElement>('[aria-invalid="true"]');
	if (!field) return false;
	field.focus({ preventScroll: true });
	field.scrollIntoView({ block: "center" });
	return true;
}
