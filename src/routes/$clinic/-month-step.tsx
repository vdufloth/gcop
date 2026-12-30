import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { Button } from "../../components/ui/button.tsx";
import type { MonthView } from "./-use-home-month.ts";

/** The dots: the current month is the last, and the first says there are more before. */
const DOTS = [0, 1, 2, 3, 4];

/**
 * Which dot is of the month shown: the last ones while it is recent, then
 * always the second, with months on both sides.
 *
 * Example: `dotOf(0)` → `4`; `dotOf(2)` → `2`; `dotOf(9)` → `1`.
 */
export function dotOf(monthsBack: number): number {
	return Math.max(1, DOTS.length - 1 - monthsBack);
}

/** Whether a dot stands for more months than the dots can show on that side. */
function isMore(dot: number, monthsBack: number): boolean {
	if (dot === 0) return true;
	return dot === DOTS.length - 1 && monthsBack > dot - dotOf(monthsBack);
}

/**
 * On a touch screen, the sign that the two figures of the month turn with a
 * finger: in the gap under them, on a phone between the two rows of cards.
 */
export function MonthDots({ monthsBack }: { monthsBack: number }) {
	const shown = dotOf(monthsBack);
	return (
		<div
			aria-hidden="true"
			className="pointer-events-none absolute top-1/2 left-1/2 hidden -translate-1/2 items-center gap-[5px] not-print:pointer-coarse:flex md:top-[calc(100%+0.5rem)] md:left-1/4"
		>
			{DOTS.map((dot) => (
				<span
					key={dot}
					className={`h-[5px] rounded-full transition-[width,background-color] duration-200 motion-reduce:transition-none ${
						dot === shown ? "w-[15px] bg-primary" : "w-[5px] bg-primary/35"
					} ${dot !== shown && isMore(dot, monthsBack) ? "scale-60" : ""}`}
				/>
			))}
		</div>
	);
}

/**
 * Round, over the edge of a card: for the mouse. On a touch screen, where the
 * finger turns the month, only the keyboard and screen readers find it.
 * `icon-xs`: the rule that makes buttons 44 px on phones would cover the figures.
 */
const ARROW =
	"absolute top-1/4 z-10 -translate-y-1/2 rounded-full text-primary shadow-sm hover:bg-primary hover:text-primary-foreground md:top-1/2 size-7 xl:size-8 pointer-coarse:not-focus-visible:sr-only print:hidden";

/** "Mês anterior" and "Próximo mês", on the outer edges of the month's two cards. */
export function MonthArrows({ canStep, step }: Pick<MonthView, "canStep" | "step">) {
	const previous = useRef<HTMLButtonElement>(null);
	const next = useRef<HTMLButtonElement>(null);

	const canGoBack = canStep(-1);
	const canGoOn = canStep(1);

	// At either end the arrow goes away: the focus, if on it, stays in the pair.
	useLayoutEffect(() => {
		const focused = document.activeElement;
		if (!canGoOn && focused === next.current) previous.current?.focus();
		if (!canGoBack && focused === previous.current) next.current?.focus();
	}, [canGoBack, canGoOn]);

	return (
		<>
			<Button
				ref={previous}
				variant="outline"
				size="icon-xs"
				aria-label="Mês anterior"
				className={`${ARROW} -left-4 ${canGoBack ? "" : "invisible"}`}
				onClick={() => step(-1)}
			>
				<ChevronLeft aria-hidden="true" className="size-4" />
			</Button>
			<Button
				ref={next}
				variant="outline"
				size="icon-xs"
				aria-label="Próximo mês"
				className={`${ARROW} -right-3.5 md:right-auto md:left-[calc(50%-1.1875rem)] xl:left-[calc(50%-1.5rem)] ${canGoOn ? "" : "invisible"}`}
				onClick={() => step(1)}
			>
				<ChevronRight aria-hidden="true" className="size-4" />
			</Button>
		</>
	);
}
