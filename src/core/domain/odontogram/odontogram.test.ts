import { describe, expect, it } from "vitest";
import { usualAgeText, usualPresence } from "./eruption.ts";
import {
	dailyMarks,
	dayLines,
	isBlank,
	isInMouth,
	markText,
	mouthChanges,
	placeChanges,
	presenceOf,
	quadrantPlaces,
	type ToothMark,
	teethInOrder,
	toothState,
} from "./marks.ts";
import { deciduousAt, isTooth, PLACES, surfaceName, toothName } from "./teeth.ts";

let count = 0;
function mark(tooth: number, changes: Partial<ToothMark> = {}): ToothMark {
	count += 1;
	return {
		id: `m${count}`,
		tooth,
		surfaces: [],
		condition: "erupted",
		kind: "found",
		date: "2027-03-01",
		voidedOn: null,
		batchId: null,
		...changes,
	};
}
const missing = (tooth: number) => mark(tooth, { condition: "missing" });

describe("teeth", () => {
	it("knows which numbers exist and which share a place", () => {
		expect([11, 48, 55, 75].every(isTooth)).toBe(true);
		expect([0, 10, 19, 56, 86, 91, 11.5].some(isTooth)).toBe(false);
		expect(deciduousAt(35)).toBe(75);
		expect(deciduousAt(36)).toBeNull();
	});

	it("names the tooth and its surfaces", () => {
		expect(toothName(75)).toBe("Segundo molar inferior esquerdo, decíduo");
		expect(toothName(14)).toBe("Primeiro pré-molar superior direito, permanente");
		expect(surfaceName(11, "biting")).toBe("Incisal");
		expect(surfaceName(16, "lingual")).toBe("Palatina");
		expect(surfaceName(36, "lingual")).toBe("Lingual");
	});
});

describe("the marks of a day", () => {
	it("are one line for each tooth, in the order they came, and the teeth that came", () => {
		expect(
			dayLines([
				mark(75, { condition: "caries", surfaces: ["biting", "mesial", "distal"] }),
				mark(36, { condition: "root_canal", kind: "done" }),
				mark(21),
				mark(11),
				mark(36, { condition: "crown", kind: "planned" }),
				mark(36, { condition: "root_canal", kind: "done" }),
				mark(75, { condition: "sealant", kind: "done", surfaces: ["buccal"] }),
				missing(51),
			]),
		).toEqual([
			"Dente 36: tratamento de canal (feito); coroa (planejado)",
			"Dente 75: cárie, oclusal, mesial e distal (encontrado); selante, vestibular (feito)",
			"Na boca: 11, 21",
			"Ausente ou esfoliado: 51",
		]);
	});
});

describe("what is in the mouth", () => {
	it("holds a deciduous and a permanent tooth at once, or none", () => {
		expect(isInMouth([], 81)).toBe(true);
		expect(isInMouth([], 41)).toBe(false);
		const both = [mark(41)];
		expect([isInMouth(both, 81), isInMouth(both, 41)]).toEqual([true, true]);
		// Losing the deciduous tooth says nothing about the permanent one.
		const none = [missing(81)];
		expect([isInMouth(none, 81), isInMouth(none, 41)]).toEqual([false, false]);
	});

	it("is unknown until something counts", () => {
		expect(isBlank([])).toBe(true);
		expect(isBlank([mark(51, { voidedOn: "2027-03-02" })])).toBe(true);
		expect(isBlank([mark(51)])).toBe(false);
	});

	it("changes a place by adding what lacks and voiding what contradicts", () => {
		const marks = [missing(81), mark(41)];
		const [gone, erupted] = marks;
		expect(
			placeChanges(marks, 41, { deciduous: "missing", permanent: "present" }),
		).toEqual({
			add: [],
			voided: [],
		});
		expect(
			placeChanges(marks, 41, { deciduous: "present", permanent: "unerupted" }),
		).toEqual({
			add: [{ tooth: 81, condition: "erupted" }],
			voided: [erupted?.id, gone?.id],
		});
	});

	it("draws both teeth of a place, and the molars up to the next to come", () => {
		const marks = [mark(41), missing(82), mark(46)];
		expect(quadrantPlaces(marks, 4, "today")).toEqual([
			[81, 41],
			[42],
			[83],
			[84],
			[85],
			[46],
			[47],
		]);
		expect(teethInOrder([], "deciduous")).toHaveLength(20);
		expect(teethInOrder([], "permanent")).toHaveLength(32);
	});

	it("keeps drawing the molars behind a lost one", () => {
		const marks = [mark(46), missing(46), mark(47)];
		expect(quadrantPlaces(marks, 4, "today").slice(5)).toEqual([[46], [47], [48]]);
	});
});

describe("how a tooth stands", () => {
	it("shows the last mark of each surface, by its date, without the voided ones", () => {
		const state = toothState(
			[
				mark(75, { condition: "restoration", kind: "done", surfaces: ["biting"] }),
				mark(75, { condition: "caries", surfaces: ["biting"], date: "2027-01-10" }),
				mark(75, { condition: "sealant", kind: "planned", surfaces: ["mesial"] }),
				mark(75, { condition: "crown", voidedOn: "2027-03-02" }),
			],
			75,
		);
		expect(state.surfaces).toEqual({
			biting: { condition: "restoration", planned: false },
			mesial: { condition: "sealant", planned: true },
		});
		expect(state).toMatchObject({ presence: "present", last: "sealant" });
	});

	it("words a mark, and groups by day what counts", () => {
		const caries = mark(55, { condition: "caries", surfaces: ["biting", "lingual"] });
		expect(markText(caries)).toBe("Cárie (oclusal, palatina)");
		expect(markText(missing(55))).toBe("Ausente ou esfoliado");
		const voided = mark(55, { voidedOn: "2027-03-02" });
		expect(dailyMarks([caries, voided])).toEqual([
			{ date: "2027-03-01", marks: [caries] },
		]);
	});
});

describe("the usual mouth of an age", () => {
	const usual = (months: number) => (place: number) => usualPresence(place, months);
	const mouthAt = (months: number) => {
		const present = PLACES.map((place) => [place, usual(months)(place)] as const);
		return {
			deciduous: present.filter(
				([place, held]) => deciduousAt(place) !== null && held.deciduous === "present",
			).length,
			permanent: present
				.filter(([, held]) => held.permanent === "present")
				.map(([place]) => place),
		};
	};

	it("goes from the first teeth to all the permanent ones but the third molars", () => {
		expect(mouthAt(4)).toEqual({ deciduous: 0, permanent: [] });
		expect(mouthAt(36)).toEqual({ deciduous: 20, permanent: [] });
		expect(mouthAt(6 * 12)).toEqual({
			deciduous: 18,
			permanent: [16, 26, 31, 36, 41, 46],
		});
		expect(mouthAt(12 * 12).deciduous).toBe(0);
		expect(mouthAt(30 * 12).permanent).toHaveLength(28);
	});

	it("filled over a blank chart, puts exactly those teeth in the mouth", () => {
		const { add, voided } = mouthChanges([], usual(6 * 12));
		expect(voided).toEqual([]);
		const marks = add.map(({ tooth, condition }) => mark(tooth, { condition }));
		for (const place of PLACES) {
			const { deciduous, permanent } = usualPresence(place, 6 * 12);
			const before = deciduousAt(place);
			expect(presenceOf(marks, place)).toBe(permanent);
			if (before !== null) expect(presenceOf(marks, before)).toBe(deciduous);
		}
		// Filled again: nothing left to change.
		expect(mouthChanges(marks, usual(6 * 12))).toEqual({ add: [], voided: [] });
	});

	it("says of a baby that the teeth are to come, never that they were lost", () => {
		const { add } = mouthChanges([], usual(12));
		expect(add.some(({ condition }) => condition === "missing")).toBe(false);
		const marks = add.map(({ tooth, condition }) => mark(tooth, { condition }));
		expect([presenceOf(marks, 71), presenceOf(marks, 55)]).toEqual([
			"present",
			"unerupted",
		]);
		// The place waits for the deciduous tooth, and the record of it stays true later.
		expect(quadrantPlaces(marks, 1, "today").slice(0, 5)).toEqual([
			[51],
			[52],
			[53],
			[54],
			[55],
		]);
		const come = placeChanges(marks, 15, {
			deciduous: "present",
			permanent: "unerupted",
		});
		expect(come).toEqual({ add: [{ tooth: 55, condition: "erupted" }], voided: [] });
		expect(presenceOf([...marks, mark(55)], 55)).toBe("present");
	});

	it("never takes back what was told by hand about one tooth", () => {
		const lost = [missing(12), mark(46), missing(46), mark(41), mark(71)];
		const all = mouthChanges(lost, () => ({
			deciduous: "missing",
			permanent: "present",
		}));
		expect(all.voided).toEqual([]);
		expect(all.add.map(({ tooth }) => tooth)).not.toContain(12);
		// Only a loss takes a deciduous tooth seen in the mouth out of it.
		expect(all.add).toContainEqual({ tooth: 71, condition: "missing" });
		const baby = mouthChanges(lost, usual(4));
		expect(baby.voided).toEqual([]);
		expect(baby.add.map(({ tooth }) => tooth)).not.toContain(71);
	});

	it("names the age in months while the first teeth come", () => {
		expect([usualAgeText(1), usualAgeText(14), usualAgeText(76)]).toEqual([
			"1 mês",
			"14 meses",
			"6 anos",
		]);
	});
});
