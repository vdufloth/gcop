import type { ComponentProps } from "react";
import {
	type BasisPoints,
	parsePercent,
	percentInputValue,
} from "../core/domain/money.ts";
import { useFieldAria } from "./form-field.tsx";
import { Input } from "./ui/input.tsx";

/**
 * Text field for a percentage ("40", "6,5"). Uncontrolled: read it from the
 * form with `readPercent(form.get(name))`, which gives basis points.
 * `invalidText`: the message under it when what was typed is not a percentage.
 *
 * Example: `<PercentInput id="clinic-tax-rate" name="taxRate" defaultBps={600}
 * invalidText="Alíquota inválida. Use um número como 6 ou 6,5." />`.
 */
export function PercentInput({
	defaultBps,
	invalidText = "Percentual inválido. Use um número como 40 ou 37,5.",
	onChange,
	...props
}: Omit<ComponentProps<typeof Input>, "type" | "defaultValue" | "value"> & {
	defaultBps?: BasisPoints;
	invalidText?: string;
}) {
	return (
		<div className="relative">
			<Input
				type="text"
				inputMode="decimal"
				autoComplete="off"
				defaultValue={defaultBps === undefined ? "" : percentInputValue(defaultBps)}
				className="pr-8"
				data-missing="Informe o percentual."
				onChange={(event) => {
					const { value } = event.currentTarget;
					// Read by the form before it saves (lib/field-problems.ts).
					event.currentTarget.setCustomValidity(
						value.trim() !== "" && parsePercent(value) === null ? invalidText : "",
					);
					onChange?.(event);
				}}
				{...props}
				{...useFieldAria(props)}
			/>
			<span
				aria-hidden="true"
				className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground"
			>
				%
			</span>
		</div>
	);
}

/** Basis points typed in a `PercentInput`, or null when it is not a percentage. */
export function readPercent(value: FormDataEntryValue | null): BasisPoints | null {
	return typeof value === "string" ? parsePercent(value) : null;
}
