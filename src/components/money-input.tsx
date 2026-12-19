import type { ComponentProps } from "react";
import { type Cents, moneyInputValue, parseBRL } from "../core/domain/money.ts";
import { Input } from "./ui/input.tsx";

/**
 * Text field for an amount in reais, typed the Brazilian way ("1.234,56",
 * "250"). Uncontrolled: read it from the form with `readMoney(form.get(name))`,
 * which gives integer cents; `onCentsChange` follows the typing (null while it
 * is not a valid amount). To replace the value from outside, change `key`.
 *
 * Example: `<MoneyInput id="amount" name="amount" defaultCents={40_000} />`.
 */
export function MoneyInput({
	defaultCents,
	onCentsChange,
	...props
}: Omit<
	ComponentProps<typeof Input>,
	"type" | "defaultValue" | "value" | "onChange" | "onBlur"
> & {
	defaultCents?: Cents | null;
	onCentsChange?: (cents: Cents | null) => void;
}) {
	return (
		<div className="relative">
			<span
				aria-hidden="true"
				className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground"
			>
				R$
			</span>
			<Input
				type="text"
				inputMode="decimal"
				autoComplete="off"
				placeholder="0,00"
				defaultValue={
					defaultCents === undefined || defaultCents === null
						? ""
						: moneyInputValue(defaultCents)
				}
				className="pl-10 tabular-nums"
				onChange={(event) => onCentsChange?.(parseBRL(event.currentTarget.value))}
				onBlur={(event) => {
					// Shows what was understood: "250" becomes "250,00".
					const cents = parseBRL(event.currentTarget.value);
					if (cents !== null) event.currentTarget.value = moneyInputValue(cents);
				}}
				{...props}
			/>
		</div>
	);
}

/** Cents typed in a `MoneyInput`, or null when it is empty or not an amount. */
export function readMoney(value: FormDataEntryValue | null): Cents | null {
	return typeof value === "string" ? parseBRL(value) : null;
}
