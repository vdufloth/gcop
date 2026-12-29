import { type KeyboardEvent, useMemo, useRef } from "react";
import {
	CONDITIONS,
	type MouthView,
	quadrantPlaces,
	type ToothMark,
	type ToothState,
	teethInOrder,
	toothState,
} from "../../core/domain/odontogram/marks.ts";
import {
	isDeciduous,
	SURFACES,
	type Tooth,
} from "../../core/domain/odontogram/teeth.ts";
import { CanalLegend, CanalMark } from "./canal-mark.tsx";
import { CHART, spotsOf, type ToothDrawing, toothDrawing } from "./geometry.ts";
import { MARK_COLORS, toothLabel } from "./marks.ts";

/** How far each arrow goes along the teeth, from the patient's right to the left. */
const ARROWS: Record<string, number> = {
	ArrowRight: 1,
	ArrowDown: 1,
	ArrowLeft: -1,
	ArrowUp: -1,
};

/**
 * The patient's mouth seen from the front, with each tooth on its arch and
 * what was marked on it. A tap (or the arrows and Enter) chooses a tooth.
 *
 * Example: `<MouthChart marks={marks} view="today" chosen={75} onChoose={setTooth} />`.
 */
export function MouthChart({
	marks,
	view,
	chosen,
	onChoose,
}: {
	marks: readonly ToothMark[];
	view: MouthView;
	chosen: Tooth;
	onChoose: (tooth: Tooth) => void;
}) {
	const chart = useRef<SVGSVGElement>(null);
	const teeth = useMemo(
		() =>
			[1, 2, 3, 4]
				.flatMap((quadrant) => spotsOf(quadrantPlaces(marks, quadrant, view)))
				.map(toothDrawing)
				.map((drawing) => ({ drawing, state: toothState(marks, drawing.tooth) })),
		[marks, view],
	);

	function onKeyDown(event: KeyboardEvent, tooth: Tooth) {
		if (event.key === "Enter" || event.key === " ") {
			event.preventDefault();
			return onChoose(tooth);
		}
		const step = ARROWS[event.key];
		if (step === undefined) return;
		event.preventDefault();
		const order = teethInOrder(marks, view);
		const next = order[(order.indexOf(tooth) + step + order.length) % order.length];
		if (next === undefined) return;
		onChoose(next);
		chart.current?.querySelector<SVGGElement>(`[data-tooth="${next}"]`)?.focus();
	}

	return (
		<div className="flex flex-col gap-2">
			{/* biome-ignore lint/a11y/useSemanticElements: a drawing has no fieldset. */}
			<svg
				ref={chart}
				role="group"
				aria-label="Boca do paciente, vista de frente"
				viewBox={`0 0 ${CHART.width} ${CHART.height}`}
				className="mx-auto w-full max-w-[480px] font-sans"
			>
				<Gums />
				{teeth.map(({ drawing, state }) => (
					<ToothButton
						key={drawing.tooth}
						drawing={drawing}
						state={state}
						chosen={drawing.tooth === chosen}
						onChoose={() => onChoose(drawing.tooth)}
						onKeyDown={(event) => onKeyDown(event, drawing.tooth)}
					/>
				))}
			</svg>
			<div className="flex justify-between text-sm text-muted-foreground">
				<span>Lado direito do paciente</span>
				<span>Lado esquerdo</span>
			</div>
			<CanalLegend />
			<p className="text-sm text-muted-foreground">
				A letra ao lado do dente resume a última marcação. Dente tracejado: ainda não
				nasceu ou não está na boca. Face tracejada: planejado.
			</p>
		</div>
	);
}

/** The upper arch with the palate, and the lower one with the tongue. */
function Gums() {
	const band =
		"M 39 286 L 39 262 A 181 218 0 0 1 401 262 L 401 286 Q 401 300 385 300 L 55 300 Q 39 300 39 286 Z";
	const inside = "M 112 300 L 112 262 A 108 158 0 0 1 328 262 L 328 300 Z";
	const word = "fill-(--mouth-text) text-[14px] font-semibold";
	return (
		<g>
			<path d={band} fill="var(--mouth-gum)" />
			<path d={inside} fill="var(--mouth-palate)" />
			<path
				d="M 220 118 L 220 218 M 220 246 L 220 292 M 212 136 Q 190 132 172 148 M 228 136 Q 250 132 268 148 M 210 156 Q 184 152 162 172 M 230 156 Q 256 152 278 172 M 210 176 Q 188 174 168 192 M 230 176 Q 252 174 272 192"
				fill="none"
				stroke="var(--mouth-palate-line)"
				strokeWidth="3"
				strokeLinecap="round"
			/>
			<g transform={`translate(0 ${CHART.height}) scale(1 -1)`}>
				<path d={band} fill="var(--mouth-gum)" />
				<path d={inside} fill="var(--mouth-floor)" />
				<path
					d="M 126 300 L 126 262 A 94 132 0 0 1 314 262 L 314 300 Z"
					fill="var(--mouth-tongue)"
				/>
				<path
					d="M 220 160 L 220 214 M 220 242 L 220 290"
					fill="none"
					stroke="var(--mouth-floor)"
					strokeWidth="4"
					strokeLinecap="round"
				/>
			</g>
			<text x={CHART.middle} y="237" textAnchor="middle" className={word}>
				Superior
			</text>
			<text x={CHART.middle} y="386" textAnchor="middle" className={word}>
				Inferior
			</text>
		</g>
	);
}

function ToothButton({
	drawing,
	state,
	chosen,
	onChoose,
	onKeyDown,
}: {
	drawing: ToothDrawing;
	state: ToothState;
	chosen: boolean;
	onChoose: () => void;
	onKeyDown: (event: KeyboardEvent) => void;
}) {
	const { tooth, hit, number, tag, isPaired, isBehind } = drawing;
	return (
		// biome-ignore lint/a11y/useSemanticElements: a <button> cannot live in a drawing.
		<g
			role="button"
			data-tooth={tooth}
			tabIndex={chosen ? 0 : -1}
			aria-label={toothLabel(tooth, state)}
			aria-pressed={chosen}
			onClick={onChoose}
			onKeyDown={onKeyDown}
			className="group cursor-pointer outline-none"
		>
			<path
				d={hit}
				fill="transparent"
				strokeWidth="3"
				className="group-focus-visible:stroke-ring"
			/>
			<Crown drawing={drawing} state={state} chosen={chosen} />
			<circle
				cx={number[0]}
				cy={number[1]}
				r="13"
				className={chosen ? "fill-primary" : "fill-none"}
			/>
			<text
				x={number[0]}
				y={number[1] + 5}
				textAnchor="middle"
				// Read over whatever colour the crown under it has.
				stroke={isBehind && !chosen ? "var(--tooth-permanent)" : undefined}
				strokeWidth="4"
				strokeLinejoin="round"
				paintOrder="stroke"
				className={`text-[15px] font-bold ${chosen ? "fill-primary-foreground" : numberColor(drawing)}`}
			>
				{tooth}
			</text>
			{state.rootCanal && state.presence === "present" ? (
				<CanalMark {...drawing.canal} planned={state.rootCanal.planned} />
			) : null}
			{state.last ? (
				<text
					x={tag[0]}
					y={tag[1] + 5}
					textAnchor="middle"
					className={`font-bold ${isPaired ? "text-[11px]" : "text-[14px]"} ${isPaired && !isBehind ? "fill-foreground" : "fill-(--mouth-text)"}`}
				>
					{CONDITIONS[state.last].tag}
				</text>
			) : null}
		</g>
	);
}

/** The number of a tooth behind another falls on the palate, not on the page. */
const numberColor = ({ isBehind }: ToothDrawing) =>
	isBehind ? "fill-(--mouth-text)" : "fill-foreground";

function Crown({
	drawing: { tooth, crown },
	state,
	chosen,
}: {
	drawing: ToothDrawing;
	state: ToothState;
	chosen: boolean;
}) {
	const there = state.presence === "present";
	const enamel = isDeciduous(tooth) ? "--tooth-deciduous" : "--tooth-permanent";
	return (
		<g>
			<path
				d={crown.outline}
				fill={`var(${there ? enamel : "--tooth-empty"})`}
				stroke={
					chosen
						? "var(--primary)"
						: `var(${there ? "--tooth-line" : "--mouth-gum-line"})`
				}
				strokeWidth={chosen ? 3.5 : 1.4}
				strokeDasharray={there ? undefined : "4 4"}
				strokeLinejoin="round"
			/>
			{there ? <CrownMarks crown={crown} state={state} /> : null}
			{state.presence === "missing" ? (
				<path
					d={crown.cross}
					fill="none"
					stroke="var(--mouth-gum-line)"
					strokeWidth="2"
					strokeLinecap="round"
				/>
			) : null}
		</g>
	);
}

function CrownMarks({
	crown,
	state,
}: {
	crown: ToothDrawing["crown"];
	state: ToothState;
}) {
	const { biting } = state.surfaces;
	return (
		<>
			{crown.cusps.map(({ center: [x, y], radius }) => (
				<circle
					key={`${x} ${y}`}
					cx={x}
					cy={y}
					r={radius}
					fill="#ffffff"
					opacity="0.5"
				/>
			))}
			{SURFACES.map((surface) => {
				const mark = state.surfaces[surface];
				if (!mark) return null;
				const color = `var(${MARK_COLORS[mark.condition]})`;
				return (
					<path
						key={surface}
						d={crown.surfaces[surface]}
						fill={color}
						fillOpacity={mark.planned ? 0.3 : 0.92}
						stroke={color}
						strokeWidth="1.6"
						strokeDasharray={mark.planned ? "4 3" : undefined}
					/>
				);
			})}
			<path
				d={crown.grooves}
				fill="none"
				stroke={biting && !biting.planned ? "#ffffff" : "var(--tooth-groove)"}
				strokeWidth="1.5"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
			{state.extraction ? (
				<path
					d={crown.cross}
					fill="none"
					stroke="var(--mark-extraction)"
					strokeWidth="4"
					strokeLinecap="round"
				/>
			) : null}
		</>
	);
}
