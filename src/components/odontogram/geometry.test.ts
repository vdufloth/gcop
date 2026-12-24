import { describe, expect, it } from "vitest";
import { isLeft, isUpper, PLACES } from "../../core/domain/odontogram/teeth.ts";
import { CHART, spotsOf, toothDrawing } from "./geometry.ts";

/** The middle of a path such as "M 1 2 L 3 4 Z". */
function centerOf(path: string): [number, number] {
	const numbers = path.match(/-?[\d.]+/g)?.map(Number) ?? [];
	const mean = (values: number[]) =>
		values.reduce((sum, value) => sum + value, 0) / values.length;
	return [
		mean(numbers.filter((_, index) => index % 2 === 0)),
		mean(numbers.filter((_, index) => index % 2 === 1)),
	];
}

function isWithin([x, y]: readonly [number, number], path: string): boolean {
	const numbers = path.match(/-?[\d.]+/g)?.map(Number) ?? [];
	let inside = false;
	for (let at = 0; at < numbers.length; at += 2) {
		const next = (at + 2) % numbers.length;
		const [ax, ay] = [numbers[at] as number, numbers[at + 1] as number];
		const [bx, by] = [numbers[next] as number, numbers[next + 1] as number];
		if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax)
			inside = !inside;
	}
	return inside;
}

describe("the drawing of the mouth", () => {
	const drawings = [1, 2, 3, 4].flatMap((quadrant) =>
		spotsOf(
			PLACES.filter((place) => Math.floor(place / 10) === quadrant).map((place) => [
				place,
			]),
		).map(toothDrawing),
	);

	it("has the patient's left on the right, and the upper arch on top", () => {
		expect(drawings).toHaveLength(32);
		for (const { tooth, crown } of drawings) {
			const [x, y] = centerOf(crown.outline);
			expect([tooth, x > CHART.middle]).toEqual([tooth, isLeft(tooth)]);
			expect([tooth, y < CHART.height / 2]).toEqual([tooth, isUpper(tooth)]);
		}
	});

	it("turns mesial to the midline and buccal to the outside", () => {
		// Along the arch from the midline: forward in the front, backward on the sides.
		const along = ([x, y]: [number, number], upper: boolean) =>
			Math.abs(x - CHART.middle) + (upper ? y : CHART.height - y);
		const fromCenter = ([x, y]: [number, number]) =>
			Math.hypot(x - CHART.middle, y - CHART.height / 2);
		for (const { tooth, crown } of drawings) {
			const at = (surface: keyof typeof crown.surfaces) =>
				centerOf(crown.surfaces[surface]);
			const upper = isUpper(tooth);
			const isInOrder = along(at("mesial"), upper) < along(at("distal"), upper);
			const isOutside = fromCenter(at("buccal")) > fromCenter(at("lingual"));
			expect([tooth, isInOrder, isOutside]).toEqual([tooth, true, true]);
		}
	});

	it("keeps each tap on its own tooth when every place holds two", () => {
		const paired = [1, 2, 3, 4].flatMap((quadrant) =>
			spotsOf(
				[1, 2, 3, 4, 5].map((position) => {
					const place = quadrant * 10 + position;
					return [place + 40, place];
				}),
			).map(toothDrawing),
		);
		for (const { tooth, number, crown } of paired) {
			for (const point of [number, centerOf(crown.outline)]) {
				// The one drawn last is on top, and takes the tap.
				const tapped = paired.filter(({ hit }) => isWithin(point, hit)).at(-1);
				expect([tooth, tapped?.tooth]).toEqual([tooth, tooth]);
			}
		}
	});
});
