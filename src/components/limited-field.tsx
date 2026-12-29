import { cn } from "cn";
import {
	type ComponentProps,
	type FormEvent,
	useEffect,
	useRef,
	useState,
} from "react";
import { charCount } from "./char-count.ts";
import { useFieldAria, useFieldError } from "./form-field.tsx";
import { Input } from "./ui/input.tsx";
import { Textarea } from "./ui/textarea.tsx";

/*
 * Fields with a character limit (`TEXT_LIMITS` of core/domain/text.ts). They
 * have no `maxLength`: the browser would cut a pasted text without a word.
 * Near the limit a counter shows under the field; past it the field is marked
 * invalid and says how much to cut. A form refused for it says the same under
 * the field (`problemsIn`), in place of the counter, and takes the person there.
 */

interface Limit {
	/** The limit, from `TEXT_LIMITS`. */
	limit: number;
}

function initialLength(value: ComponentProps<"input">["defaultValue"]): number {
	return typeof value === "string" ? value.length : 0;
}

/** What the caller may already say about the field; the counter adds to it. */
interface FieldAria {
	id?: string;
	defaultValue?: unknown;
	"aria-invalid"?: ComponentProps<"input">["aria-invalid"];
	"aria-describedby"?: string;
}

/** Tracks the length of an uncontrolled field and words its counter. */
function useCounter<Control extends HTMLInputElement | HTMLTextAreaElement>(
	field: FieldAria,
	limit: number,
) {
	const control = useRef<Control>(null);
	const refused = useFieldError(field.id ?? "").error !== undefined;
	const [length, setLength] = useState(() =>
		initialLength(field.defaultValue as string),
	);
	const count = charCount(length, limit);
	const problem = count?.over ? count.text : "";
	const isCounting = count !== null && !(refused && count.over);
	const counterId = field.id ? `${field.id}-count` : undefined;
	const describedBy = [field["aria-describedby"], isCounting ? counterId : undefined]
		.filter(Boolean)
		.join(" ");
	// Read by the form before it saves (lib/field-problems.ts).
	useEffect(() => {
		control.current?.setCustomValidity(problem);
	}, [problem]);
	return {
		control,
		onInput: (event: FormEvent<HTMLInputElement | HTMLTextAreaElement>) =>
			setLength(event.currentTarget.value.length),
		fieldProps: {
			"aria-invalid": count?.over ? true : field["aria-invalid"],
			"aria-describedby": describedBy || undefined,
		},
		counter: isCounting ? (
			<p
				id={counterId}
				// Announced only past the limit; the count itself would be noise.
				role={count.over ? "status" : undefined}
				className={`text-xs tabular-nums ${count.over ? "text-destructive" : "text-muted-foreground"}`}
			>
				{count.text}
			</p>
		) : null,
	};
}

/**
 * An `Input` with a character limit and its counter.
 *
 * Example: `<LimitedInput id="expense-description" name="description" limit={TEXT_LIMITS.name} />`.
 */
export function LimitedInput({
	limit,
	onInput,
	...props
}: ComponentProps<"input"> & Limit) {
	const counter = useCounter<HTMLInputElement>(
		{ ...props, ...useFieldAria(props) },
		limit,
	);
	return (
		<>
			<Input
				ref={counter.control}
				{...props}
				{...counter.fieldProps}
				onInput={(event) => {
					counter.onInput(event);
					onInput?.(event);
				}}
			/>
			{counter.counter}
		</>
	);
}

/**
 * A `Textarea` with a character limit and its counter. It grows with the
 * text up to a height, then scrolls inside (the dialog's buttons stay close).
 *
 * Example: `<LimitedTextarea id="appointment-notes" name="notes" limit={TEXT_LIMITS.text} />`.
 */
export function LimitedTextarea({
	limit,
	onInput,
	...props
}: ComponentProps<"textarea"> & Limit) {
	const counter = useCounter<HTMLTextAreaElement>(
		{ ...props, ...useFieldAria(props) },
		limit,
	);
	return (
		<>
			<Textarea
				ref={counter.control}
				{...props}
				{...counter.fieldProps}
				className={cn("max-h-48", props.className)}
				onInput={(event) => {
					counter.onInput(event);
					onInput?.(event);
				}}
			/>
			{counter.counter}
		</>
	);
}
