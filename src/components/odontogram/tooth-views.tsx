import type { SurfaceState, ToothState } from "../../core/domain/odontogram/marks.ts";
import {
	isDeciduous,
	isLeft,
	isUpper,
	SURFACES,
	type Surface,
	surfaceName,
	type Tooth,
} from "../../core/domain/odontogram/teeth.ts";
import { CanalMark } from "./canal-mark.tsx";
import {
	crownPaths,
	crownSize,
	FRONT_VIEWS,
	formOf,
	type Placement,
} from "./geometry.ts";
import { MARK_COLORS } from "./marks.ts";

const enamelOf = (tooth: Tooth) =>
	`var(${isDeciduous(tooth) ? "--tooth-deciduous" : "--tooth-permanent"})`;

/** What is only planned is faded. */
const opacityOf = ({ planned }: SurfaceState) => (planned ? 0.35 : 0.9);

/**
 * One tooth enlarged: from the front with its root, and from above, where a
 * tap chooses a surface. The surfaces are also buttons with text elsewhere:
 * the drawing is a shortcut for the finger and the mouse.
 */
export function ToothViews({
	tooth,
	state,
	surfaces,
	onSurface,
}: {
	tooth: Tooth;
	state: ToothState;
	surfaces: readonly Surface[];
	/** Absent when there is no surface to choose. */
	onSurface?: (surface: Surface) => void;
}) {
	return (
		<div
			aria-hidden="true"
			className="flex items-center justify-center gap-3 rounded-lg bg-muted px-2 py-3 sm:gap-6"
		>
			<figure className="w-[120px] shrink text-center">
				<FrontView tooth={tooth} state={state} />
				<figcaption className="text-sm text-muted-foreground">De frente</figcaption>
			</figure>
			<figure className="w-[210px] shrink text-center">
				<TopView
					tooth={tooth}
					state={state}
					surfaces={surfaces}
					onSurface={onSurface}
				/>
				<figcaption className="text-sm text-muted-foreground">
					{onSurface ? "De cima: toque na face" : "De cima"}
				</figcaption>
			</figure>
		</div>
	);
}

function FrontView({ tooth, state }: { tooth: Tooth; state: ToothState }) {
	const view = FRONT_VIEWS[formOf(tooth)];
	const there = state.presence === "present";
	// What covers every surface (a crown) also covers the front.
	const [first, ...others] = SURFACES.map((surface) => state.surfaces[surface]);
	const cover = others.every(
		(mark) => mark?.condition === first?.condition && mark?.planned === first?.planned,
	)
		? first
		: undefined;
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 120 170"
			className={`h-[170px] w-full ${there ? "" : "opacity-40"}`}
		>
			<g transform={isUpper(tooth) ? undefined : "translate(0 170) scale(1 -1)"}>
				<path
					d={view.root}
					fill="var(--tooth-root)"
					stroke="var(--tooth-line)"
					strokeWidth="1.5"
				/>
				<path
					d={view.canal}
					fill="none"
					stroke={`var(${state.rootCanal ? "--mark-root-canal" : "--tooth-groove"})`}
					strokeWidth={state.rootCanal ? 5 : 1.5}
					strokeDasharray={state.rootCanal?.planned ? "7 6" : undefined}
					strokeLinecap="round"
				/>
				<path
					d={view.crown}
					fill={enamelOf(tooth)}
					stroke="var(--tooth-line)"
					strokeWidth="1.5"
				/>
				{cover ? (
					<path
						d={view.crown}
						fill={`var(${MARK_COLORS[cover.condition]})`}
						fillOpacity={opacityOf(cover)}
					/>
				) : null}
				<path
					d={view.detail}
					fill="none"
					stroke="var(--tooth-groove)"
					strokeWidth="1.5"
					strokeLinecap="round"
				/>
				{there && state.extraction ? <ExtractionCross path={FRONT_CROSS} /> : null}
			</g>
		</svg>
	);
}

/** Over the crown of every form (`FRONT_VIEWS`). */
const FRONT_CROSS = "M 32 98 L 88 150 M 88 98 L 32 150";

/** "Extração indicada": the same X as on the chart; a tap goes through it. */
function ExtractionCross({ path }: { path: string }) {
	return (
		<path
			d={path}
			fill="none"
			stroke="var(--mark-extraction)"
			strokeWidth="6"
			strokeLinecap="round"
			pointerEvents="none"
		/>
	);
}

const CENTER = [105, 85] as const;

function TopView({
	tooth,
	state,
	surfaces,
	onSurface,
}: {
	tooth: Tooth;
	state: ToothState;
	surfaces: readonly Surface[];
	onSurface?: (surface: Surface) => void;
}) {
	const [width, depth] = crownSize(tooth);
	const scale = Math.min(124 / width, 104 / depth);
	const side = isLeft(tooth) ? 1 : -1;
	const up = isUpper(tooth) ? 1 : -1;
	const place: Placement = (x, y) => [
		CENTER[0] + (side * x * width * scale) / 2,
		CENTER[1] - (up * y * depth * scale) / 2,
	];
	const crown = crownPaths(tooth, place, (Math.min(width, depth) * scale) / 2);
	const there = state.presence === "present";
	const { extraction, rootCanal } = state;
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 210 170"
			className={`h-[170px] w-full font-sans ${there ? "" : "opacity-40"}`}
		>
			<path
				d={crown.outline}
				fill={enamelOf(tooth)}
				stroke="var(--tooth-line)"
				strokeWidth="2"
			/>
			{[...SURFACES].reverse().map((surface) => (
				<SurfaceShape
					key={surface}
					surface={surface}
					path={crown.surfaces[surface]}
					mark={state.surfaces[surface]}
					chosen={surfaces.includes(surface)}
					onChoose={onSurface}
				/>
			))}
			<path
				d={crown.grooves}
				fill="none"
				stroke="var(--tooth-groove)"
				strokeWidth="2.5"
				strokeLinecap="round"
				strokeLinejoin="round"
				pointerEvents="none"
			/>
			{there && extraction ? <ExtractionCross path={crown.cross} /> : null}
			{there && rootCanal ? (
				<CanalMark center={CENTER} radius={8} planned={rootCanal.planned} />
			) : null}
			<SurfaceNames
				tooth={tooth}
				halfWidth={(width * scale) / 2}
				halfDepth={(depth * scale) / 2}
			/>
		</svg>
	);
}

function SurfaceShape({
	surface,
	path,
	mark,
	chosen,
	onChoose,
}: {
	surface: Surface;
	path: string;
	mark: ToothState["surfaces"][Surface];
	chosen: boolean;
	onChoose?: (surface: Surface) => void;
}) {
	const color = mark ? MARK_COLORS[mark.condition] : "--primary";
	const opacity = mark ? opacityOf(mark) : chosen ? 0.22 : 0;
	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: a shortcut for the pointer; the buttons with the same names serve the keyboard.
		<path
			d={path}
			fill={`var(${color})`}
			fillOpacity={opacity}
			stroke={chosen ? "var(--primary)" : "var(--tooth-line)"}
			strokeWidth={chosen ? 3 : 1}
			strokeLinejoin="round"
			pointerEvents="all"
			className={onChoose ? "cursor-pointer" : undefined}
			onClick={onChoose ? () => onChoose(surface) : undefined}
		/>
	);
}

function SurfaceNames({
	tooth,
	halfWidth,
	halfDepth,
}: {
	tooth: Tooth;
	halfWidth: number;
	halfDepth: number;
}) {
	const [x, y] = CENTER;
	const side = isLeft(tooth) ? 1 : -1;
	const [top, bottom]: [Surface, Surface] = isUpper(tooth)
		? ["buccal", "lingual"]
		: ["lingual", "buccal"];
	const names: [string, number, number][] = [
		[surfaceName(tooth, top), x, y - halfDepth - 10],
		[surfaceName(tooth, bottom), x, y + halfDepth + 20],
		["D", x + side * (halfWidth + 22), y + 4],
		["M", x - side * (halfWidth + 22), y + 4],
	];
	return names.map(([name, left, down]) => (
		<text
			key={name}
			x={left}
			y={down}
			textAnchor="middle"
			className="fill-muted-foreground text-[13px] font-semibold"
		>
			{name}
		</text>
	));
}
