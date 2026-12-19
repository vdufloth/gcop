import type { ComponentProps } from "react";
import {
	type BasisPoints,
	parsePercent,
	percentInputValue,
} from "../core/domain/money.ts";
import { Input } from "./ui/input.tsx";

/**
 * Text field for a percentage ("40", "6,5"). Uncontrolled: read it from the
 * form with `readPercent(form.get(name))`, which gives basis points.
 */
export function PercentInput({
	defaultBps,
	...props
}: Omit<ComponentProps<typeof Input>, "type" | "defaultValue" | "value"> & {
	defaultBps?: BasisPoints;
}) {
	return (
		<div className="relative">
			<Input
				type="text"
				inputMode="decimal"
				autoComplete="off"
				defaultValue={defaultBps === undefined ? "" : percentInputValue(defaultBps)}
				className="pr-8"
				{...props}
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
