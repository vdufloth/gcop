import type { ComponentProps } from "react";
import { useFieldAria } from "./form-field.tsx";
import { NativeSelect, NativeSelectOption } from "./ui/native-select.tsx";

export interface SelectOption {
	value: string;
	label: string;
}

/**
 * Full-width select over the phone's native picker. `emptyLabel` adds a first
 * option with value "" ("Todos", "Nenhum").
 *
 * Example: `<OptionSelect name="partnerId" emptyLabel="Sem parceiro" options={partners} />`.
 */
export function OptionSelect({
	options,
	emptyLabel,
	...props
}: Omit<ComponentProps<typeof NativeSelect>, "children"> & {
	options: SelectOption[];
	emptyLabel?: string;
}) {
	return (
		<div className="grid [&>div]:w-full">
			<NativeSelect {...props} {...useFieldAria(props)}>
				{emptyLabel === undefined ? null : (
					<NativeSelectOption value="">{emptyLabel}</NativeSelectOption>
				)}
				{options.map((option) => (
					<NativeSelectOption key={option.value} value={option.value}>
						{option.label}
					</NativeSelectOption>
				))}
			</NativeSelect>
		</div>
	);
}
