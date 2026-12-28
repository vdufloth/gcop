import type { ComponentProps } from "react";
import type { ChartGroup } from "../core/use-cases/expense-categories.ts";
import { useFieldAria } from "./form-field.tsx";
import {
	NativeSelect,
	NativeSelectOptGroup,
	NativeSelectOption,
} from "./ui/native-select.tsx";

/**
 * The categories of the chart of accounts grouped by group, over the phone's
 * native picker. Only active ones, plus `keep` (the category the record
 * already has, even if it was deactivated since). `emptyLabel` adds a first
 * option with value "".
 *
 * Example: `<CategorySelect name="categoryId" chart={chart} keep={expense.categoryId} />`.
 */
export function CategorySelect({
	chart,
	keep,
	emptyLabel,
	...props
}: Omit<ComponentProps<typeof NativeSelect>, "children"> & {
	chart: readonly ChartGroup[];
	keep?: string | null;
	emptyLabel?: string;
}) {
	return (
		<div className="grid [&>div]:w-full">
			<NativeSelect {...props} {...useFieldAria(props)}>
				{emptyLabel === undefined ? null : (
					<NativeSelectOption value="">{emptyLabel}</NativeSelectOption>
				)}
				{chart.map((group) => {
					const shown = group.categories.filter(
						(category) => (category.active && group.active) || category.id === keep,
					);
					if (shown.length === 0) return null;
					return (
						<NativeSelectOptGroup key={group.id} label={group.name}>
							{shown.map((category) => (
								<NativeSelectOption key={category.id} value={category.id}>
									{category.name}
								</NativeSelectOption>
							))}
						</NativeSelectOptGroup>
					);
				})}
			</NativeSelect>
		</div>
	);
}
