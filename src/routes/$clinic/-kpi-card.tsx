import type { LucideIcon } from "lucide-react";
import { type ReactNode, useRef } from "react";
import { SWIPES, useSwipe } from "../../components/use-swipe.ts";
import { MonthArrows, MonthDots } from "./-month-step.tsx";
import type { MonthView } from "./-use-home-month.ts";

/** The colours of each figure's flower and icon (`--kpi-*`, styles.css). */
const TONES = {
	profit: "fill-kpi-profit text-kpi-profit-foreground",
	appointments: "fill-kpi-appointments text-kpi-appointments-foreground",
	upcoming: "fill-kpi-upcoming text-kpi-upcoming-foreground",
	charges: "fill-kpi-charges text-kpi-charges-foreground",
};

/** The angles of the flower's five petals. */
const PETALS = [0, 72, 144, 216, 288];

/** An icon over a flower of five petals, like the ones of the clinic's wallpaper. */
function FlowerIcon({ icon: Icon, tone }: { icon: LucideIcon; tone: string }) {
	return (
		<span
			className={`relative flex size-8 shrink-0 items-center justify-center @min-[8.5rem]:size-10 xl:@min-[8.5rem]:size-12 ${tone}`}
		>
			<svg
				aria-hidden="true"
				viewBox="-20 -20 40 40"
				className="absolute inset-0 size-full"
			>
				{PETALS.map((angle) => (
					<ellipse
						key={angle}
						cy="-9.5"
						rx="8.6"
						ry="9.8"
						transform={`rotate(${angle})`}
					/>
				))}
				<circle r="9" />
			</svg>
			<Icon
				aria-hidden="true"
				className="relative size-4 fill-none @min-[8.5rem]:size-[1.125rem] xl:@min-[8.5rem]:size-[1.3rem]"
			/>
		</span>
	);
}

/** The width of a character in ems, in the widest of the themes' heading faces at 700. */
function emOf(char: string): number {
	if (/\d/.test(char)) return 0.64;
	if (/[R$]/.test(char)) return 0.7;
	return char === "-" ? 0.44 : 0.29;
}

function emsOf(figure: string): number {
	return [...figure].reduce((ems, char) => ems + emOf(char), 0);
}

/**
 * One font size for every figure of the row, the one at which the longest fits
 * its card whole: money is never cut, and no figure is larger than another.
 * The cards have the same width (`cqi`), so the same text size suits all.
 *
 * Example: `figureFontSize(["R$ 10,00", "3"])` → `"min(var(--figure-size), 22.03cqi)"`.
 */
export function figureFontSize(figures: string[]): string {
	const fitting = 100 / Math.max(1, ...figures.map(emsOf));
	return `min(var(--figure-size), ${fitting.toFixed(2)}cqi)`;
}

export interface Kpi {
	tone: keyof typeof TONES;
	icon: LucideIcon;
	figure: string;
	/** Written in red; the minus sign says it too. */
	negative?: boolean;
	/** Of the month shown: it turns with a finger, and with the arrows. */
	ofMonth?: boolean;
	/** A few words at the corner: the month, how many are today, how many are late. */
	context?: ReactNode;
	/** The label as a link: it covers the whole card, which has no other one. */
	link: (className: string) => ReactNode;
}

/** The link's own box is the label; what is pressed is the card it covers. */
const COVERING =
	"text-[length:clamp(0.75rem,9.5cqi,0.875rem)] leading-tight font-semibold text-muted-foreground outline-none after:absolute after:inset-0 after:rounded-xl";

/**
 * What of a month's card goes with the finger (`--drag`, `useSwipe`): the
 * figure and the month's name. The icon and the label, which are of every
 * month, stay. What moves is drawn over the link that covers the card: the
 * press goes through it.
 */
const TURNS =
	"pointer-events-none translate-x-(--drag) transition-[translate,opacity] duration-150 in-data-dragging:transition-none motion-reduce:translate-none motion-reduce:transition-none";

/** Coming in, from the side of the month that is now shown. */
const COMES_IN = {
	"-1": "motion-safe:animate-in motion-safe:slide-in-from-left-10 motion-safe:fade-in",
	"0": "",
	"1": "motion-safe:animate-in motion-safe:slide-in-from-right-10 motion-safe:fade-in",
};

/**
 * The key figures of the home, in cards of the same size: two by two on a
 * phone, in one row from `md` on. Each card leads to its screen. The first two,
 * `ofMonth`, show the month of `view`: a finger moved sideways over them, or
 * the arrows on a computer, turns it. `announce` is what screen readers hear
 * when it turns.
 *
 * Example: `<KpiCards view={view} announce="" kpis={[{ tone: "profit", icon: ChartColumn,
 * figure: "R$ 10,00", ofMonth: true,
 * link: (className) => <Link className={className} …>Lucro líquido</Link> }]} />`.
 */
export function KpiCards({
	kpis,
	view,
	announce,
}: {
	kpis: Kpi[];
	view: MonthView;
	announce: string;
}) {
	const frame = useRef<HTMLElement>(null);
	const { canStep, step, isWaiting } = view;
	const swipe = useSwipe({ frame, canStep, onStep: step });
	const comesIn = COMES_IN[view.direction];
	// The figures of the month before wait, dimmed; only the new ones come in.
	const figureTurns = `${TURNS} ${isWaiting ? "opacity-35" : comesIn}`;
	const fontSize = figureFontSize(kpis.map((kpi) => kpi.figure));
	return (
		<section
			ref={frame}
			aria-label="Indicadores"
			className="relative md:pointer-coarse:mb-2"
		>
			<MonthArrows canStep={canStep} step={step} />
			<dl className="grid auto-rows-fr grid-cols-2 gap-2.5 max-md:pointer-coarse:gap-y-5.5 [--figure-size:1.5rem] md:grid-cols-4 xl:gap-4 xl:[--figure-size:1.75rem]">
				{kpis.map(({ tone, icon, figure, negative, ofMonth, context, link }) => (
					<div
						key={tone}
						{...(ofMonth ? swipe : {})}
						className={`${ofMonth ? `${SWIPES} overflow-hidden` : ""} @container relative flex min-w-0 flex-col rounded-xl border bg-card px-3 pt-2.5 pb-2 outline-offset-2 outline-ring hover:border-ring/60 has-[a:focus-visible]:outline-2 xl:px-5 xl:pt-4 xl:pb-3`}
					>
						<dt className="flex flex-1 flex-col gap-1.5 xl:gap-2.5">
							<FlowerIcon icon={icon} tone={TONES[tone]} />
							{link(COVERING)}
						</dt>
						<dd
							key={ofMonth ? `figure-${view.figures.month}` : "figure"}
							className={`${ofMonth ? figureTurns : ""} font-heading text-xl leading-tight font-bold whitespace-nowrap tabular-nums ${negative ? "text-destructive" : ""}`}
							style={{ fontSize }}
						>
							{figure}
						</dd>
						{context ? (
							<dd
								key={ofMonth ? `context-${view.month}` : "context"}
								className={`${ofMonth ? `${TURNS} ${comesIn}` : ""} ${ofMonth && view.monthsBack > 0 ? "font-bold text-primary" : "text-muted-foreground"} pointer-events-none absolute top-2.5 right-3 flex h-8 max-w-[calc(100%-3.75rem)] items-center text-right text-xs leading-tight @min-[8.5rem]:h-10 @min-[8.5rem]:text-[0.8125rem] xl:top-4 xl:right-5 xl:@min-[8.5rem]:h-12 xl:@min-[8.5rem]:text-sm`}
							>
								{context}
							</dd>
						) : null}
					</div>
				))}
			</dl>
			<MonthDots monthsBack={view.monthsBack} />
			<p aria-live="polite" className="sr-only">
				{announce}
			</p>
		</section>
	);
}
