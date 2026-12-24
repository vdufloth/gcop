import { type ComponentProps, useState } from "react";
import { Input } from "./ui/input.tsx";

/**
 * An `Input` whose text is checked when the person leaves it: `check` answers
 * how to write it ("52998224725" → "529.982.247-25"), or null when it is wrong,
 * and then the field is marked and `message` shows under it. Blank is fine.
 * Saving still validates on the server; this only says where the mistake is.
 *
 * The message sits over the gap below the field and never moves the page: it
 * shows up as the person presses the next thing, and a "Salvar" that moved
 * between press and release would lose the click. Keep it to one short line.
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
	const [invalid, setInvalid] = useState(false);
	const messageId = `${props.id}-problem`;

	function checkField(field: HTMLInputElement) {
		const text = field.value.trim();
		const written = text === "" ? "" : check(text);
		setInvalid(written === null);
		if (written !== null) field.value = written;
	}

	return (
		<div className="relative">
			<Input
				{...props}
				aria-invalid={invalid || undefined}
				aria-describedby={invalid ? messageId : undefined}
				onInput={() => setInvalid(false)}
				onBlur={(event) => checkField(event.currentTarget)}
				// Enter saves without leaving the field.
				onKeyDown={(event) => {
					if (event.key === "Enter") checkField(event.currentTarget);
				}}
			/>
			{invalid ? (
				<p
					id={messageId}
					role="status"
					className="absolute top-full left-0 text-xs whitespace-nowrap text-destructive"
				>
					{message}
				</p>
			) : null}
		</div>
	);
}
