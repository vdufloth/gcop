/**
 * After a save failed: takes the user to the first field marked invalid
 * (`aria-invalid`, as a text past its limit is), so the problem is in sight on
 * a phone even when it sits far up a long form. Does nothing when no field is
 * marked: the message alone says what is wrong.
 *
 * Example: `if (failed) focusFirstInvalid(formElement)`.
 */
export function focusFirstInvalid(form: HTMLElement | null): void {
	// After the render that re-enabled the fields.
	requestAnimationFrame(() => {
		const field = form?.querySelector<HTMLElement>('[aria-invalid="true"]');
		if (!field) return;
		field.focus({ preventScroll: true });
		field.scrollIntoView({ block: "center" });
	});
}
