import { ChevronLeft, ChevronRight } from "lucide-react";
import { type ReactNode, useRef } from "react";
import { Button } from "./ui/button.tsx";

/** The arrows: 44 px to tap, 40 below 375 px, where the row has no room for more. */
const ARROW = "aria-disabled:opacity-50 max-[374px]:min-w-10! max-[374px]:w-10";

/**
 * Previous and next around what is being shown, and the way back to the current
 * one (`onCurrent`, only while another is shown): the frame the month and the
 * year switchers share. On a phone that way back
 * reads "Hoje", which fits in the same row down to 360 px.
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
	onCurrent,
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
	/** Back to the current month or year; absent while it is the one shown. */
	onCurrent?: () => void;
}) {
	const noun = unit.toLowerCase();
	const next = useRef<HTMLButtonElement>(null);

	function showCurrent() {
		// The button goes away with the press: the focus stays in the row.
		next.current?.focus();
		onCurrent?.();
	}

	return (
		<div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
			{/* The arrows stay beside what they move; only the way back may wrap (320 px). */}
			<div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
				<Button
					variant="outline"
					size="icon"
					aria-label={`${unit} anterior`}
					aria-disabled={!canStepBack}
					className={ARROW}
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
					ref={next}
					variant="outline"
					size="icon"
					aria-label={`Próximo ${noun}`}
					aria-disabled={!canStepForward}
					className={ARROW}
					onClick={() => (canStepForward ? onStep(1) : undefined)}
				>
					<ChevronRight aria-hidden="true" />
				</Button>
			</div>
			{onCurrent ? (
				<Button
					variant="ghost"
					size="sm"
					className="max-sm:min-w-11 max-sm:px-1.5 max-[374px]:min-w-10! max-[374px]:px-1!"
					onClick={showCurrent}
				>
					<span className="sm:hidden">Hoje</span>{" "}
					<span className="max-sm:sr-only">{unit} atual</span>
				</Button>
			) : null}
		</div>
	);
}
