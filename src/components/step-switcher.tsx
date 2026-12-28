import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "./ui/button.tsx";

/**
 * Previous and next around what is being shown, with room for more controls
 * after them: the frame the month and the year switchers share.
 *
 * Example: `<StepSwitcher unit="Mês" label="março de 2027" onStep={step} />`.
 */
export function StepSwitcher({
	unit,
	label,
	labelClassName,
	canStepBack = true,
	canStepForward = true,
	announce,
	onStep,
	children,
}: {
	/** "Mês" or "Ano": names the two buttons ("Mês anterior", "Próximo mês"). */
	unit: "Mês" | "Ano";
	label: ReactNode;
	labelClassName: string;
	canStepBack?: boolean;
	canStepForward?: boolean;
	/**
	 * Said by screen readers when it changes, for a `label` that is not plain
	 * text (fields): the label itself is then not announced.
	 */
	announce?: string;
	onStep: (count: -1 | 1) => void;
	children?: ReactNode;
}) {
	const noun = unit.toLowerCase();
	return (
		<div className="flex flex-wrap items-center gap-2">
			{/* The arrows stay beside what they move; only the extra controls wrap. */}
			<div className="flex min-w-0 items-center gap-2">
				<Button
					variant="outline"
					size="icon"
					aria-label={`${unit} anterior`}
					aria-disabled={!canStepBack}
					className="aria-disabled:opacity-50"
					onClick={() => (canStepBack ? onStep(-1) : undefined)}
				>
					<ChevronLeft aria-hidden="true" />
				</Button>
				{announce === undefined ? (
					<span
						aria-live="polite"
						className={`text-center font-medium ${labelClassName}`}
					>
						{label}
					</span>
				) : (
					<>
						<span className={labelClassName}>{label}</span>
						<span aria-live="polite" className="sr-only">
							{announce}
						</span>
					</>
				)}
				<Button
					variant="outline"
					size="icon"
					aria-label={`Próximo ${noun}`}
					aria-disabled={!canStepForward}
					className="aria-disabled:opacity-50"
					onClick={() => (canStepForward ? onStep(1) : undefined)}
				>
					<ChevronRight aria-hidden="true" />
				</Button>
			</div>
			{children}
		</div>
	);
}
