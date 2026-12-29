import { type ComponentProps, useEffect, useRef, useState } from "react";
import { useFieldAria, useFieldError } from "./form-field.tsx";
import { Input } from "./ui/input.tsx";

/**
 * An `Input` whose text is checked when the person leaves it: `check` answers
 * how to write it ("52998224725" → "529.982.247-25"), or null when it is wrong,
 * and then the field is marked and `message` shows under it. Blank is fine.
 * A field that opens with a wrong text (left like that on another step) says so.
 * Saving still validates on the server; this only says where the mistake is,
 * and a form refused while it is wrong says the same under the field
 * (`problemsIn`), in place of this message.
 *
 * The message sits over the gap below the field and never moves the page: it
 * shows up as the person presses the next thing, and a "Salvar" that moved
 * between press and release would lose the click. Keep it to one short line; a
 * hint of the field gives it the place meanwhile (`FormField`).
 *
 * Example: `<CheckedInput id="patient-zip" name="zipCode" check={writtenZipCode}
 * message="CEP inválido: são 8 números." />`.
 */
export function CheckedInput({
	check,
	message,
	...props
}: Omit<ComponentProps<"input">, "id" | "onBlur" | "onInput" | "onKeyDown"> & {
	id: string;
	check: (text: string) => string | null;
	message: string;
}) {
	const field = useRef<HTMLInputElement>(null);
	const [wrong, setWrong] = useState(() => {
		const text = String(props.defaultValue ?? "").trim();
		return text !== "" && check(text) === null;
	});
	const refused = useFieldError(props.id).error !== undefined;
	const invalid = wrong && !refused;
	const aria = useFieldAria(props);
	const messageId = `${props.id}-problem`;

	// Read by the form before it saves (lib/field-problems.ts).
	useEffect(() => {
		field.current?.setCustomValidity(wrong ? message : "");
	}, [wrong, message]);

	function checkField(input: HTMLInputElement) {
		const text = input.value.trim();
		const written = text === "" ? "" : check(text);
		setWrong(written === null);
		input.setCustomValidity(written === null ? message : "");
		if (written !== null) input.value = written;
	}

	return (
		<div className="relative">
			<Input
				ref={field}
				{...props}
				{...aria}
				aria-invalid={invalid || aria["aria-invalid"]}
				aria-describedby={invalid ? messageId : aria["aria-describedby"]}
				onInput={(event) => {
					setWrong(false);
					event.currentTarget.setCustomValidity("");
				}}
				onBlur={(event) => checkField(event.currentTarget)}
				// Enter saves without leaving the field.
				onKeyDown={(event) => {
					if (event.key === "Enter") checkField(event.currentTarget);
				}}
			/>
			{invalid ? (
				<p
					id={messageId}
					data-check-message=""
					role="status"
					className="absolute top-full left-0 text-xs whitespace-nowrap text-destructive"
				>
					{message}
				</p>
			) : null}
		</div>
	);
}
