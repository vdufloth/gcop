import type { ComponentProps } from "react";
import { useFieldAria } from "./form-field.tsx";
import { Input } from "./ui/input.tsx";

/**
 * shadcn's `Input` for use inside a `FormField`: it is marked invalid and
 * described by the field's message and hint. The app's other controls
 * (`MoneyInput`, `OptionSelect`, `LimitedInput`…) already do the same.
 *
 * Example: `<FormField label="Data" htmlFor="receipt-date"><FormInput
 * id="receipt-date" name="date" type="date" required /></FormField>`.
 */
export function FormInput(props: ComponentProps<"input">) {
	return <Input {...props} {...useFieldAria(props)} />;
}
