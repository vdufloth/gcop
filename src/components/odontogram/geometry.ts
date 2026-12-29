import {
	isDeciduous,
	isLeft,
	isUpper,
	positionOf,
	type Surface,
	type Tooth,
} from "../../core/domain/odontogram/teeth.ts";

/*
 * The shapes of the odontogram: the outline of each kind of crown, and where
 * each tooth sits on the arch. Only drawing: what is marked on a tooth comes
 * from core/domain/odontogram.
 */

export type Point = readonly [number, number];

/** The chart's drawing area; the lower arch mirrors the upper one in it. */
export const CHART = { width: 440, height: 610, middle: 220 };

type Form = "incisor" | "canine" | "premolar" | "upperMolar" | "lowerMolar";

/** Width along the arch and depth across it, in millimetres, from the midline. */
const SIZES = {
	permanent: {
		upper: [
			[8.5, 7],
			[6.8, 6.2],
			[7.6, 8],
			[7, 9],
			[7, 9],
			[10, 11],
			[9.6, 11],
			[8.6, 10],
		],
		lower: [
			[6, 6.2],
			[6.2, 6.5],
			[7, 7.6],
			[7, 7.8],
			[7.2, 8.4],
			[11, 10.4],
			[10.4, 10.2],
			[9.8, 9.4],
		],
	},
	deciduous: {
		upper: [
			[6.6, 5.4],
			[5.4, 5],
			[6.8, 6.4],
			[7.2, 8.4],
			[8.6, 9.8],
		],
		lower: [
			[5, 4.8],
			[5, 5],
			[5.8, 5.6],
			[7.8, 7.2],
			[9.8, 8.8],
		],
	},
} as const;

export function crownSize(tooth: Tooth): Point {
	const set = SIZES[isDeciduous(tooth) ? "deciduous" : "permanent"];
	const sizes: readonly Point[] = set[isUpper(tooth) ? "upper" : "lower"];
	return sizes[positionOf(tooth) - 1] ?? [7, 7];
}

export function formOf(tooth: Tooth): Form {
	const position = positionOf(tooth);
	if (position <= 2) return "incisor";
	if (position === 3) return "canine";
	if (!isDeciduous(tooth) && position <= 5) return "premolar";
	return isUpper(tooth) ? "upperMolar" : "lowerMolar";
}

interface CrownShape {
	/** From above, in a box from -1 to 1: x grows to distal, y to buccal. */
	outline: Point[];
	biting: Point[];
	grooves: Point[][];
	/** Centre and radius of each cusp's highlight. */
	cusps: [number, number, number][];
}

const OUTLINE_POINTS = 48;
/** How square the outline is: 2 is an ellipse. */
const SQUARENESS: Record<Form, number> = {
	incisor: 2.7,
	canine: 1.9,
	premolar: 2.3,
	upperMolar: 3.2,
	lowerMolar: 3.6,
};
/** Dents between the cusps: angle, width and depth. */
const DENTS: Record<Form, [number, number, number][]> = {
	incisor: [],
	canine: [],
	premolar: [],
	upperMolar: [
		[1.57, 0.22, 0.09],
		[4.71, 0.22, 0.07],
	],
	lowerMolar: [
		[1.25, 0.16, 0.07],
		[1.95, 0.16, 0.07],
		[4.71, 0.2, 0.07],
	],
};
/** How each form narrows to the inner side. */
const TAPER: Record<Form, (point: Point) => Point> = {
	incisor: ([x, y]) => [x * (1 + 0.2 * y), y],
	canine: ([x, y]) => [x * (1 + 0.12 * y), y],
	premolar: ([x, y]) => [x * (1 + 0.06 * y), y],
	upperMolar: ([x, y]) => [x - 0.09 * y, y],
	lowerMolar: (point) => point,
};
const GROOVES: Record<Form, Point[][]> = {
	incisor: [
		[
			[-0.62, 0.12],
			[0.62, 0.12],
		],
	],
	canine: [
		[
			[-0.45, 0],
			[0, 0.16],
			[0.45, 0],
		],
		[
			[0, 0.16],
			[0, -0.4],
		],
	],
	premolar: [
		[
			[-0.52, 0.2],
			[-0.42, -0.02],
			[0, -0.08],
			[0.42, -0.02],
			[0.52, 0.2],
		],
		[
			[-0.42, -0.02],
			[-0.52, -0.22],
		],
		[
			[0.42, -0.02],
			[0.52, -0.22],
		],
	],
	upperMolar: [
		[
			[-0.5, 0.06],
			[-0.2, 0],
			[0.02, 0.06],
			[0.08, 0.52],
		],
		[
			[-0.2, 0],
			[0.12, -0.12],
			[0.5, -0.02],
		],
		[
			[0.12, -0.12],
			[0.2, -0.52],
		],
	],
	lowerMolar: [
		[
			[-0.55, 0],
			[-0.25, -0.06],
			[0, 0.04],
			[0.28, -0.06],
			[0.55, 0],
		],
		[
			[-0.25, -0.06],
			[-0.22, 0.52],
		],
		[
			[0.28, -0.06],
			[0.3, 0.5],
		],
		[
			[0, 0.04],
			[0, -0.54],
		],
	],
};
const CUSPS: Record<Form, [number, number, number][]> = {
	incisor: [],
	canine: [[0, 0.3, 0.2]],
	premolar: [
		[0, 0.42, 0.26],
		[0, -0.44, 0.22],
	],
	upperMolar: [
		[-0.42, 0.42, 0.22],
		[0.42, 0.4, 0.2],
		[-0.32, -0.42, 0.24],
		[0.5, -0.42, 0.16],
	],
	lowerMolar: [
		[-0.52, 0.4, 0.18],
		[0.02, 0.42, 0.18],
		[0.56, 0.36, 0.14],
		[-0.4, -0.42, 0.22],
		[0.4, -0.42, 0.22],
	],
};

function outlineOf(form: Form): Point[] {
	const power = SQUARENESS[form];
	return Array.from({ length: OUTLINE_POINTS }, (_, index) => {
		const angle = (index / OUTLINE_POINTS) * 2 * Math.PI;
		const cos = Math.cos(angle);
		const sin = Math.sin(angle);
		let radius = (Math.abs(cos) ** power + Math.abs(sin) ** power) ** (-1 / power);
		for (const [at, width, depth] of DENTS[form]) {
			radius *= 1 - depth * Math.exp(-(((angle - at) / width) ** 2));
		}
		return TAPER[form]([radius * cos, radius * sin]);
	});
}

/** The biting face within the outline: a strip on a front tooth, a table on others. */
function bitingOf(form: Form, outline: Point[]): Point[] {
	if (form === "incisor") return outline.map(([x, y]) => [x * 0.76, y * 0.26 + 0.12]);
	if (form === "canine") return outline.map(([x, y]) => [x * 0.55, y * 0.42 + 0.06]);
	return outline.map(([x, y]) => [x * 0.6, y * 0.58]);
}

function shapeOf(form: Form): CrownShape {
	const outline = outlineOf(form);
	const biting = bitingOf(form, outline);
	return { outline, biting, grooves: GROOVES[form], cusps: CUSPS[form] };
}

const SHAPES: Record<Form, CrownShape> = {
	incisor: shapeOf("incisor"),
	canine: shapeOf("canine"),
	premolar: shapeOf("premolar"),
	upperMolar: shapeOf("upperMolar"),
	lowerMolar: shapeOf("lowerMolar"),
};

/** From the crown's own box (-1 to 1) to the drawing. */
export type Placement = (x: number, y: number) => Point;

const textOf = ([x, y]: Point) => `${x.toFixed(1)} ${y.toFixed(1)}`;

export function pathOf(points: readonly Point[], closed = false): string {
	return `M ${points.map(textOf).join(" L ")}${closed ? " Z" : ""}`;
}

/** Where on the outline each side face begins and ends. */
const SIDES: [Exclude<Surface, "biting">, number][] = [
	["distal", -6],
	["buccal", 6],
	["mesial", 18],
	["lingual", 30],
];
const SIDE_POINTS = 12;

export interface CrownPaths {
	outline: string;
	surfaces: Record<Surface, string>;
	grooves: string;
	cross: string;
	cusps: { center: Point; radius: number }[];
}

/** The paths of a crown seen from above, placed on the drawing. */
export function crownPaths(tooth: Tooth, place: Placement, scale: number): CrownPaths {
	const shape = SHAPES[formOf(tooth)];
	const placed = (points: readonly Point[]) => points.map(([x, y]) => place(x, y));
	const outline = placed(shape.outline);
	const biting = placed(shape.biting);
	const at = (points: Point[], index: number) =>
		points[(index + OUTLINE_POINTS) % OUTLINE_POINTS] as Point;
	const side = (start: number) => {
		const steps = Array.from({ length: SIDE_POINTS + 1 }, (_, step) => start + step);
		return pathOf(
			[
				...steps.map((step) => at(outline, step)),
				...steps.reverse().map((step) => at(biting, step)),
			],
			true,
		);
	};
	const sides = Object.fromEntries(
		SIDES.map(([surface, from]) => [surface, side(from)]),
	);
	return {
		outline: pathOf(outline, true),
		surfaces: { ...sides, biting: pathOf(biting, true) } as Record<Surface, string>,
		grooves: shape.grooves.map((line) => pathOf(placed(line))).join(" "),
		cross: [
			pathOf([place(-0.75, -0.75), place(0.75, 0.75)]),
			pathOf([place(-0.75, 0.75), place(0.75, -0.75)]),
		].join(" "),
		cusps: shape.cusps.map(([x, y, radius]) => ({
			center: place(x, y),
			radius: radius * scale,
		})),
	};
}

/** The ellipse the teeth sit on: half width, height, and where the front is. */
const ARCH = { across: 148, deep: 200, front: 66, length: 290 };
/** Pixels per millimetre at most, so that few teeth do not become huge. */
const LARGEST_SCALE = 6.1;
const STEP = 0.002;
/** The permanent tooth behind a deciduous one is drawn smaller, to fit. */
const BEHIND_SCALE = 0.74;

interface Spot {
	tooth: Tooth;
	width: number;
	depth: number;
	/** From the midline and from the top, before mirroring. */
	x: number;
	y: number;
	/** The direction of the arch there. */
	along: Point;
	/** Whether the place holds two teeth, and this is the one behind. */
	pair: "front" | "behind" | null;
}

/** Walks the arch from the midline, one place after the other. */
export function spotsOf(places: readonly (readonly Tooth[])[]): Spot[] {
	const widths = places.map(([tooth]) => crownSize(tooth as Tooth)[0]);
	const total = widths.reduce((sum, width) => sum + width, 0);
	const scale = Math.min(LARGEST_SCALE, ARCH.length / total);
	let angle = 0;
	let walked = 0;
	let before = 0;
	return places.flatMap((place, index) => {
		const goal = (before + (widths[index] as number) / 2) * scale;
		before += widths[index] as number;
		while (walked < goal && angle < Math.PI / 2) {
			walked +=
				Math.hypot(ARCH.across * Math.cos(angle), ARCH.deep * Math.sin(angle)) * STEP;
			angle += STEP;
		}
		return spotsAt(place, angle, Math.max(0, goal - walked), scale);
	});
}

function spotsAt(
	[tooth, behind]: readonly Tooth[],
	angle: number,
	/** What is left to walk once the arch ends, straight back. */
	rest: number,
	scale: number,
): Spot[] {
	const dx = ARCH.across * Math.cos(angle);
	const dy = ARCH.deep * Math.sin(angle);
	const length = Math.hypot(dx, dy);
	const along: Point = [dx / length, dy / length];
	const [width, depth] = crownSize(tooth as Tooth);
	const front: Spot = {
		tooth: tooth as Tooth,
		width: width * scale * 0.96,
		depth: depth * scale * 0.94,
		x: ARCH.across * Math.sin(angle),
		y: ARCH.front + ARCH.deep * (1 - Math.cos(angle)) + rest,
		along,
		pair: behind === undefined ? null : "front",
	};
	if (behind === undefined) return [front];
	const [widthBehind, depthBehind] = crownSize(behind);
	const depthDrawn = depthBehind * scale * BEHIND_SCALE;
	const distance = (front.depth + depthDrawn) / 2 + 1;
	return [
		front,
		{
			...front,
			tooth: behind,
			width: widthBehind * scale * BEHIND_SCALE,
			depth: depthDrawn,
			x: front.x - along[1] * distance,
			y: front.y + along[0] * distance,
			pair: "behind",
		},
	];
}

export interface ToothDrawing {
	tooth: Tooth;
	crown: CrownPaths;
	/** What answers to a tap: the tooth and its number. */
	hit: string;
	number: Point;
	/** Where the letter of the last mark goes. */
	tag: Point;
	/** Shares its place with another tooth: the letter is small, beside the number. */
	isPaired: boolean;
	isBehind: boolean;
	/** Where the sign of a root canal goes, clear of a number that is on the crown. */
	canal: { center: Point; radius: number };
}

/** A tooth on the chart, mirrored to its side and arch. */
export function toothDrawing(spot: Spot): ToothDrawing {
	const { tooth, width, depth, along, pair } = spot;
	const side = isLeft(tooth) ? 1 : -1;
	const vertical = (y: number) => (isUpper(tooth) ? y : CHART.height - y);
	const place: Placement = (x, y) => {
		const a = (x * width) / 2;
		const b = (y * depth) / 2;
		return [
			CHART.middle + side * (spot.x + along[0] * a + along[1] * b),
			vertical(spot.y + along[1] * a - along[0] * b),
		];
	};
	const half = depth / 2;
	// The number sits outside the gum; it needs more room where the arch runs down.
	const away = Math.max(half, 21 + 13 * along[1]) + 13;
	const isBehind = pair === "behind";
	// Behind the front teeth there is no room inside the arch: the number goes on the crown.
	const isOnCrown = isBehind && positionOf(tooth) <= 2;
	const inside = isOnCrown ? 0 : -1 - 14 / half;
	const from = isBehind ? 1 : (away + 12) / half;
	const to = isOnCrown ? -1 : isBehind ? -1 - 27 / half : pair ? -1 : -1.15;
	const hit = [
		place(-1.02, to),
		place(1.02, to),
		place(1.02, from),
		place(-1.02, from),
	];
	const number = isBehind ? place(0, inside) : place(0, away / half);
	return {
		tooth,
		crown: crownPaths(tooth, place, Math.min(width, depth) / 2),
		hit: pathOf(hit, true),
		number,
		tag: isOnCrown
			? place(0, -1 - 9 / half)
			: pair
				? [number[0] + 19, number[1] - 12]
				: place(0, -1 - 13 / half),
		isPaired: pair !== null,
		isBehind,
		canal: isOnCrown
			? { center: place(0.85, 0), radius: 3.4 }
			: { center: place(0, 0), radius: isBehind ? 4 : 5 },
	};
}

/** A tooth from the front, root up; lower teeth are drawn upside down. */
interface FrontView {
	root: string;
	canal: string;
	crown: string;
	detail: string;
}

export const FRONT_VIEWS: Record<Form, FrontView> = {
	incisor: {
		root: "M 42 98 C 44 60 50 18 60 14 C 70 18 76 60 78 98 Z",
		canal: "M 60 28 L 60 118",
		crown:
			"M 41 98 C 50 88 70 88 79 98 C 84 118 86 140 82 152 C 70 157 50 157 38 152 C 34 140 36 118 41 98 Z",
		detail: "M 52 134 L 51 148 M 68 134 L 69 148",
	},
	canine: {
		root: "M 42 96 C 43 52 50 8 61 6 C 71 10 77 54 78 96 Z",
		canal: "M 60 20 L 60 116",
		crown:
			"M 41 96 C 50 85 70 85 79 96 C 86 114 87 130 80 142 L 61 158 L 40 142 C 33 130 34 114 41 96 Z",
		detail: "M 60 116 L 60 146",
	},
	premolar: {
		root: "M 40 98 C 40 60 46 22 57 18 C 68 20 78 58 80 98 Z",
		canal: "M 58 32 L 59 114",
		crown:
			"M 39 98 C 50 88 70 88 81 98 C 90 114 90 130 82 142 L 60 155 L 38 142 C 30 130 30 114 39 98 Z",
		detail: "M 60 118 L 60 146",
	},
	upperMolar: {
		root: "M 22 100 C 16 64 16 34 28 24 C 38 28 42 58 48 76 C 52 52 56 28 62 26 C 68 30 70 54 74 76 C 80 56 84 30 94 24 C 106 36 104 66 98 100 Z",
		canal: "M 29 40 C 31 66 38 90 50 112 M 61 40 L 60 112 M 92 40 C 90 66 82 90 70 112",
		crown:
			"M 21 100 C 40 90 80 90 99 100 C 110 116 108 134 100 146 C 88 156 72 152 60 144 C 48 152 32 156 20 146 C 12 134 10 116 21 100 Z",
		detail: "M 60 122 L 60 142",
	},
	lowerMolar: {
		root: "M 20 100 C 16 62 20 26 34 20 C 46 26 48 60 58 80 C 62 80 62 80 64 80 C 72 60 76 28 88 20 C 102 28 104 64 100 100 Z",
		canal: "M 34 36 C 36 66 42 92 52 112 M 88 36 C 86 66 80 92 70 112",
		crown:
			"M 19 100 C 40 90 80 90 101 100 C 112 116 110 134 102 146 C 92 155 82 152 74 144 C 66 153 54 153 46 144 C 38 152 28 155 18 146 C 10 134 8 116 19 100 Z",
		detail: "M 46 124 L 46 142 M 74 124 L 74 142",
	},
};
