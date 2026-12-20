/**
 * Whether a key event comes from a field with its list open (an ARIA
 * combobox with `aria-expanded="true"`, such as the `SearchPicker`): its Escape
 * folds the list and must not also close the dialog around it.
 *
 * This works because Radix listens for Escape on the document in the capture
 * phase, before the field's own handler: the dialog's `onEscapeKeyDown` still
 * sees the list open and can let the field have the key.
 *
 * Example: `<DialogContent onEscapeKeyDown={(e) => { if (isOpenCombobox(e)) e.preventDefault(); }}>`.
 */
export function isOpenCombobox(event: Event): boolean {
	const target = event.target;
	return (
		target instanceof Element &&
		target.getAttribute("role") === "combobox" &&
		target.getAttribute("aria-expanded") === "true"
	);
}
