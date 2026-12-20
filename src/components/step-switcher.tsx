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
	onStep,
	children,
}: {
	/** "Mês" or "Ano": names the two buttons ("Mês anterior", "Próximo mês"). */
	unit: "Mês" | "Ano";
	label: ReactNode;
	labelClassName: string;
	canStepBack?: boolean;
	canStepForward?: boolean;
	onStep: (count: -1 | 1) => void;
	children?: ReactNode;
}) {
	const noun = unit.toLowerCase();
	return (
		<div className="flex flex-wrap items-center gap-2">
			<Button
				variant="outline"
				size="icon"
				aria-label={`${unit} anterior`}
				disabled={!canStepBack}
				onClick={() => onStep(-1)}
			>
				<ChevronLeft aria-hidden="true" />
			</Button>
			<span aria-live="polite" className={`text-center font-medium ${labelClassName}`}>
				{label}
			</span>
			<Button
				variant="outline"
				size="icon"
				aria-label={`Próximo ${noun}`}
				disabled={!canStepForward}
				onClick={() => onStep(1)}
			>
				<ChevronRight aria-hidden="true" />
			</Button>
			{children}
		</div>
	);
}
