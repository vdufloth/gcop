import type { ComponentProps } from "react";
import { type Cents, moneyInputValue, parseBRL } from "../core/domain/money.ts";
import { useFieldAria } from "./form-field.tsx";
import { Input } from "./ui/input.tsx";

/** What an amount that cannot be read gets, under its field. */
export const INVALID_AMOUNT = "Valor inválido. Use um número como 150,00.";

/**
 * Text field for an amount in reais, typed the Brazilian way ("1.234,56",
 * "250"). Uncontrolled: read it from the form with `readMoney(form.get(name))`
 * (`core/domain/money.ts`), which gives integer cents; `onCentsChange` follows the typing (null while it
 * is not a valid amount, with `isReadable` telling an empty field from a text
 * that is not an amount). To replace the value from outside, change `key`.
 * `invalidText`: the message when what was typed is not an amount.
 *
 * Example: `<MoneyInput id="amount" name="amount" defaultCents={40_000} />`.
 */
export function MoneyInput({
	defaultCents,
	onCentsChange,
	invalidText = INVALID_AMOUNT,
	...props
}: Omit<
	ComponentProps<typeof Input>,
	"type" | "defaultValue" | "value" | "onChange" | "onBlur"
> & {
	defaultCents?: Cents | null;
	onCentsChange?: (cents: Cents | null, isReadable: boolean) => void;
	invalidText?: string;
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
				data-missing="Informe o valor."
				onChange={(event) => {
					const { value } = event.currentTarget;
					const cents = parseBRL(value);
					const isReadable = cents !== null || value.trim() === "";
					// Read by the form before it saves (lib/field-problems.ts).
					event.currentTarget.setCustomValidity(isReadable ? "" : invalidText);
					onCentsChange?.(cents, isReadable);
				}}
				onBlur={(event) => {
					// Shows what was understood: "250" becomes "250,00".
					const cents = parseBRL(event.currentTarget.value);
					if (cents !== null) event.currentTarget.value = moneyInputValue(cents);
				}}
				{...props}
				{...useFieldAria(props)}
			/>
		</div>
	);
}
