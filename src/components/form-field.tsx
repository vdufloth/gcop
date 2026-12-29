import { createContext, type ReactNode, useContext, useMemo } from "react";
import type { FieldErrors } from "../lib/field-problems.ts";
import { Label } from "./ui/label.tsx";

/** What the form around knows of its fields; made by `useRefusal`. */
export interface FieldErrorsState {
	/** The message of each refused field, by the control's `id`. */
	errors: FieldErrors;
	/** Takes a field's message back. */
	clearField: (id: string) => void;
}

const FormErrors = createContext<FieldErrorsState>({
	errors: {},
	clearField: () => {},
});

/** Gives the fields inside a form their messages (`refusal.fieldErrors`). */
export const FieldErrorsProvider = FormErrors.Provider;

/**
 * The message of one field of the form around, and how to take it back when
 * the field is set by something that fires no change event (a picked item).
 */
export function useFieldError(id: string): {
	error: string | undefined;
	clear: () => void;
} {
	const { errors, clearField } = useContext(FormErrors);
	return { error: errors[id], clear: () => clearField(id) };
}

interface Description {
	htmlFor: string;
	errorId?: string;
	hintId?: string;
}

const Field = createContext<Description | null>(null);

interface FieldAria {
	id?: string;
	"aria-invalid"?: React.AriaAttributes["aria-invalid"];
	"aria-describedby"?: string;
}

/**
 * The ARIA attributes of a control inside a `FormField`: invalid while the
 * field has a message, and described by the message and the hint. Adds to what
 * the caller already says; a control whose `id` is not the field's
 * `htmlFor` (the second list of a month) gets only its own.
 *
 * Example: `<Input {...props} {...useFieldAria(props)} />`.
 */
export function useFieldAria(props: FieldAria): Omit<FieldAria, "id"> {
	const field = useContext(Field);
	const own = field !== null && field.htmlFor === props.id ? field : null;
	const describedBy = [props["aria-describedby"], own?.errorId, own?.hintId]
		.filter(Boolean)
		.join(" ");
	return {
		"aria-invalid": own?.errorId ? true : props["aria-invalid"],
		"aria-describedby": describedBy || undefined,
	};
}

function ErrorText({ id, live, text }: { id?: string; live: boolean; text: string }) {
	return (
		<p
			id={id}
			// A refusal of the form moves the focus to the field, which reads it.
			role={live ? "status" : undefined}
			className="text-sm break-words text-destructive"
		>
			{text}
		</p>
	);
}

/**
 * The message of the field `id`, for a control that shows it itself
 * (`FormField.errorInside`).
 */
export function FieldErrorText({ id }: { id: string }) {
	const { error } = useFieldError(id);
	return error ? <ErrorText id={errorIdOf(id)} live={false} text={error} /> : null;
}

const errorIdOf = (id: string) => `${id}-error`;

/**
 * A labelled form control; `htmlFor` must match the control's `id`. Under it
 * come the message of what is wrong, when the form refused the field, and the
 * hint. `error` is for a message the screen works out as the person types; it
 * is announced as it appears, and gives way to the form's, which knows more.
 * `errorInside`: the control has more under it (a list) and shows the message
 * right below its field (`FieldErrorText`).
 */
export function FormField({
	label,
	htmlFor,
	hint,
	error: liveError,
	errorInside = false,
	children,
}: {
	label: string;
	htmlFor: string;
	hint?: ReactNode;
	error?: string | null;
	errorInside?: boolean;
	children: ReactNode;
}) {
	const { error: refused } = useFieldError(htmlFor);
	const error = refused || liveError;
	const errorId = error ? errorIdOf(htmlFor) : undefined;
	const hintId = hint ? `${htmlFor}-hint` : undefined;
	const field = useMemo(
		() => ({ htmlFor, errorId, hintId }),
		[htmlFor, errorId, hintId],
	);
	return (
		<div className="group/field flex flex-col gap-2">
			<Label htmlFor={htmlFor}>{label}</Label>
			<Field value={field}>{children}</Field>
			{error && !errorInside ? (
				<ErrorText id={errorId} live={!refused} text={error} />
			) : null}
			{hint ? (
				<p
					id={hintId}
					// `CheckedInput` writes its message over the gap: it stands in for the hint.
					className="text-xs text-muted-foreground group-has-[[data-check-message]]/field:invisible"
				>
					{hint}
				</p>
			) : null}
		</div>
	);
}
