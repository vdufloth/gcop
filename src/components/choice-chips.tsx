import { cn } from "cn";

export interface Choice<Value> {
	value: Value;
	label: string;
	/** A colour token (`--mark-caries`) shown as a small square before the label. */
	color?: string;
}

/**
 * Round buttons to choose with one tap; which are on is up to the caller, so
 * it serves for one choice or for many.
 *
 * Example: `<ChoiceChips legend="Tipo" choices={KINDS} isOn={(kind) => kind === chosen}
 * onPick={setChosen} />`.
 */
export function ChoiceChips<Value extends string | number | boolean | null>({
	legend,
	hideLegend = false,
	choices,
	isOn,
	onPick,
	disabled = false,
}: {
	legend: string;
	/** Keeps the legend for screen readers only; "phone": where something else says it. */
	hideLegend?: boolean | "phone";
	choices: readonly Choice<Value>[];
	/** Absent when each button does something instead of choosing. */
	isOn?: (value: Value) => boolean;
	onPick: (value: Value) => void;
	/** Still focusable, so that saving does not drop the focus. */
	disabled?: boolean;
}) {
	return (
		<fieldset className="min-w-0" aria-disabled={disabled}>
			<legend
				className={
					hideLegend === true
						? "sr-only"
						: `mb-2 text-sm font-medium ${hideLegend === "phone" ? "max-md:sr-only" : ""}`
				}
			>
				{legend}
			</legend>
			<div className="flex flex-wrap gap-2">
				{choices.map(({ value, label, color }) => (
					<button
						key={String(value)}
						type="button"
						aria-pressed={isOn?.(value)}
						aria-disabled={disabled}
						onClick={() => (disabled ? undefined : onPick(value))}
						className={cn(
							"inline-flex min-h-11 items-center gap-2 rounded-full border border-input bg-background px-4 text-sm font-medium outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-disabled:opacity-60 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground lg:pointer-fine:min-h-9",
							color && "px-3",
						)}
					>
						{color ? (
							<svg aria-hidden="true" viewBox="0 0 12 12" className="size-3 shrink-0">
								<rect
									x="0.5"
									y="0.5"
									width="11"
									height="11"
									rx="3"
									fill={`var(${color})`}
									stroke="var(--background)"
								/>
							</svg>
						) : null}
						{label}
					</button>
				))}
			</div>
		</fieldset>
	);
}
