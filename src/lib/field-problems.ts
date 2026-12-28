import { formatDate } from "../core/domain/dates.ts";

/*
 * What is wrong with the fields of a form, all at once, in the app's words.
 * The forms are `noValidate` (the browser's bubble shows one problem at a time,
 * in the browser's language); the fields keep the browser's own attributes
 * (`required`, `min`, `max`), which are read here. This is a convenience for
 * who is typing: the rules are the use case's.
 */

/** The message of each field that has a problem, by the control's `id`. */
export type FieldErrors = Readonly<Record<string, string>>;

/** What a control says about itself; a real `<input>` or `<select>` fits. */
export interface CheckedControl {
	type: string;
	validity: Partial<ValidityState>;
	/** The message a control set for itself (`setCustomValidity`). */
	validationMessage: string;
	min?: string;
	max?: string;
	/** `data-missing`: what to say when it is required and blank. */
	missing?: string;
}

function dateProblem({ validity, min, max }: CheckedControl): string {
	if (validity.badInput)
		return "Data incompleta ou inexistente. Confira o dia e o mês.";
	if (validity.rangeOverflow && max) return `Use uma data até ${formatDate(max)}.`;
	if (validity.rangeUnderflow && min)
		return `Use uma data a partir de ${formatDate(min)}.`;
	return "Data inválida.";
}

function numberProblem({ min, max }: CheckedControl): string {
	if (min && max) return `Use um número inteiro de ${min} a ${max}.`;
	return "Use um número inteiro.";
}

/**
 * The message for a control the browser finds invalid, or null for a valid one.
 *
 * Example: `problemOf({ type: "date", validity: { rangeOverflow: true }, max:
 * "2027-03-15", validationMessage: "" })` → `"Use uma data até 15/03/2027."`.
 */
export function problemOf(control: CheckedControl): string | null {
	const { type, validity } = control;
	if (validity.valid) return null;
	if (validity.customError) return control.validationMessage;
	// A half-typed date also counts as blank: say what is there.
	if (validity.valueMissing && !validity.badInput) {
		if (control.missing) return control.missing;
		return type === "date" ? "Informe a data." : "Preencha este campo.";
	}
	if (type === "date") return dateProblem(control);
	if (type === "number") return numberProblem(control);
	if (type === "email") return "E-mail inválido.";
	return "Valor inválido.";
}

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

function isControl(element: Element): element is Control {
	return (
		element instanceof HTMLInputElement ||
		element instanceof HTMLSelectElement ||
		element instanceof HTMLTextAreaElement
	);
}

/**
 * Every problem of a form's fields, by `id`; empty when there is none.
 *
 * Example: `problemsIn(form)` → `{ "receipt-date": "Informe a data." }`.
 */
export function problemsIn(form: HTMLFormElement | HTMLFieldSetElement): FieldErrors {
	const problems: Record<string, string> = {};
	for (const control of form.elements) {
		if (!isControl(control) || !control.id || !control.willValidate) continue;
		const problem = problemOf({
			type: control.type,
			validity: control.validity,
			validationMessage: control.validationMessage,
			min: control.getAttribute("min") ?? undefined,
			max: control.getAttribute("max") ?? undefined,
			missing: control.dataset.missing,
		});
		if (problem) problems[control.id] = problem;
	}
	return problems;
}

/** The control where each thing of the input is typed, by its path in the input. */
export type FieldIds = Readonly<Record<string, string>>;

/**
 * What the server found wrong, at the fields of `ids`; what has no field there
 * comes in `others`, for the form's own message.
 *
 * Example: `placeProblems([{ path: "name", message: "Informe o nome." }], { name:
 * "payer-name" })` → `{ fields: { "payer-name": "Informe o nome." }, others: [] }`.
 */
export function placeProblems(
	problems: readonly { path: string; message: string }[],
	ids: FieldIds,
): { fields: FieldErrors; others: string[] } {
	const fields: Record<string, string> = {};
	const others = new Set<string>();
	for (const { path, message } of problems) {
		const id = ids[path];
		if (id === undefined) others.add(message);
		else fields[id] ??= message;
	}
	return { fields, others: [...others] };
}
