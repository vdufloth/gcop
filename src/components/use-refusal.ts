import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { type FieldErrors, problemsIn } from "../lib/field-problems.ts";
import { focusFirstInvalid } from "../lib/focus-invalid.ts";
import type { FieldErrorsState } from "./form-field.tsx";

/** Why a form was not saved: a message for the whole form, for fields, or both. */
export interface Refusal {
	error?: string;
	/** Messages under the fields, by the control's `id`. */
	fields?: FieldErrors;
	/** The record changed elsewhere: only loading it again solves it. */
	conflict?: boolean;
}

export interface RefusalState {
	/** What `FormRefusal` shows; `attempt` tells one answer from the next. */
	message: { text: string; conflict: boolean; attempt: number } | null;
	/** For `FieldErrorsProvider`, around the fields. */
	fieldErrors: FieldErrorsState;
	/**
	 * Shows why it was not saved and takes the person to the problem. The
	 * message of a field that is not on the screen goes to the form's.
	 */
	refuse: (refusal: Refusal) => void;
	/**
	 * Refuses every field with a problem at once: what the form itself found and
	 * what each field says of itself (`problemsIn`), which knows better (a date
	 * half typed is not a missing one). False when the save can go on.
	 */
	refuseInvalid: (found?: FieldErrors) => boolean;
	/** The last attempt was answered with something else than a refusal. */
	clear: () => void;
	/**
	 * A field changed: its message goes, and so does the form's, which speaks
	 * of what was sent. A conflict stays, whatever is typed.
	 *
	 * Example: `<form onChange={(event) => refusal.edited(event.target)}>`.
	 */
	edited: (field?: EventTarget | null) => void;
	/** For `FormRefusal`. */
	messageRef: RefObject<HTMLDivElement | null>;
}

type Shown = Refusal & { attempt: number };

function without(fields: FieldErrors | undefined, id: string): FieldErrors {
	const { [id]: _gone, ...rest } = fields ?? {};
	return rest;
}

/**
 * What a form shows after a save that did not go through, for dialogs and
 * page forms alike. The message of the last attempt stays while the next one
 * is on its way (the page does not jump, and nothing is said before there is
 * an answer). Each refusal takes the focus to the first refused field or, with
 * none and `focusMessage`, to the message itself (a page form may have it out
 * of sight; a dialog never does).
 *
 * Example: `const refusal = useRefusal(form, { focusMessage: true })`, then
 * `if (refusal.refuseInvalid()) return;`.
 */
export function useRefusal(
	form: RefObject<HTMLFormElement | HTMLFieldSetElement | null>,
	{ focusMessage = false } = {},
): RefusalState {
	const [shown, setShown] = useState<Shown | null>(null);
	const attempts = useRef(0);
	const messageRef = useRef<HTMLDivElement>(null);
	const attempt = shown?.attempt;

	useEffect(() => {
		if (attempt === undefined) return;
		if (focusFirstInvalid(form.current) || !focusMessage) return;
		messageRef.current?.focus({ preventScroll: true });
		messageRef.current?.scrollIntoView({ block: "center" });
	}, [attempt, form, focusMessage]);

	const fieldErrors = useMemo(
		() => ({
			errors: shown?.fields ?? {},
			clearField: (id: string) =>
				setShown(
					(current) => current && { ...current, fields: without(current.fields, id) },
				),
		}),
		[shown?.fields],
	);

	function refuse({ error = "", fields = {}, conflict }: Refusal) {
		attempts.current += 1;
		const entries = Object.entries(fields);
		const isHere = ([id]: [string, string]) =>
			Boolean(form.current?.querySelector(`#${CSS.escape(id)}`));
		const elsewhere = entries.filter((entry) => !isHere(entry)).map(([, text]) => text);
		setShown({
			error: [error, ...elsewhere].filter(Boolean).join(" "),
			fields: Object.fromEntries(entries.filter(isHere)),
			conflict,
			attempt: attempts.current,
		});
	}

	return {
		message: shown?.error
			? {
					text: shown.error,
					conflict: shown.conflict === true,
					attempt: shown.attempt,
				}
			: null,
		fieldErrors,
		refuse,
		refuseInvalid(found) {
			const fields = { ...found, ...(form.current ? problemsIn(form.current) : {}) };
			if (Object.keys(fields).length === 0) return false;
			refuse({ fields });
			return true;
		},
		clear: () => setShown(null),
		edited(field) {
			const id = field instanceof Element ? field.id : "";
			setShown((current) => {
				if (current === null) return null;
				const fields = without(current.fields, id);
				return { ...current, fields, error: current.conflict ? current.error : "" };
			});
		},
		messageRef,
	};
}
