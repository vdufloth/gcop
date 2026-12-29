import type { IsoDate } from "../dates.ts";
import {
	deciduousAt,
	isDeciduous,
	PLACES,
	positionOf,
	SURFACES,
	type Surface,
	surfaceName,
	type Tooth,
} from "./teeth.ts";

/** Seen in the mouth, to be done, or done here. */
export const MARK_KINDS = ["found", "planned", "done"] as const;
export type MarkKind = (typeof MARK_KINDS)[number];

export const MARK_KIND_LABELS: Record<MarkKind, string> = {
	found: "Encontrado",
	planned: "Planejado",
	done: "Feito",
};

export const TOOTH_CONDITIONS = [
	"caries",
	"restoration",
	"sealant",
	"fracture",
	"root_canal",
	"crown",
	"extraction",
	"missing",
	"erupted",
	"unerupted",
] as const;
export type ToothCondition = (typeof TOOTH_CONDITIONS)[number];

interface ConditionRules {
	label: string;
	/** What stands beside the tooth on the chart: colour is never the only sign. */
	tag: string;
	/** About the whole tooth: no surface is chosen. */
	whole: boolean;
	/** The kinds that make sense for it; the first is the usual one. */
	kinds: readonly MarkKind[];
}

export const CONDITIONS: Record<ToothCondition, ConditionRules> = {
	caries: { label: "Cárie", tag: "C", whole: false, kinds: ["found"] },
	restoration: { label: "Restauração", tag: "R", whole: false, kinds: MARK_KINDS },
	sealant: { label: "Selante", tag: "S", whole: false, kinds: MARK_KINDS },
	fracture: { label: "Fratura", tag: "F", whole: false, kinds: ["found"] },
	root_canal: {
		label: "Tratamento de canal",
		tag: "TC",
		whole: true,
		kinds: MARK_KINDS,
	},
	crown: { label: "Coroa", tag: "CO", whole: true, kinds: MARK_KINDS },
	extraction: {
		label: "Extração indicada",
		tag: "EI",
		whole: true,
		kinds: ["planned"],
	},
	missing: {
		label: "Ausente ou esfoliado",
		tag: "A",
		whole: true,
		kinds: ["found", "done"],
	},
	// Told on the day it was seen there, which is not the day it came.
	erupted: { label: "Na boca", tag: "", whole: true, kinds: ["found"] },
	// Only of a deciduous tooth: a permanent one is not there until told.
	unerupted: { label: "Ainda não nasceu", tag: "", whole: true, kinds: ["found"] },
};

/** What says whether a tooth is in the mouth, and not how it is. */
export const isPresence = (condition: ToothCondition) =>
	condition === "missing" || isToldByPlace(condition);

/** Told for the place of the tooth ("Nesta posição, hoje"), never as a mark. */
export const isToldByPlace = (condition: ToothCondition) =>
	condition === "erupted" || condition === "unerupted";

export interface ToothMark {
	id: string;
	tooth: Tooth;
	/** Empty for what is about the whole tooth. */
	surfaces: readonly Surface[];
	condition: ToothCondition;
	kind: MarkKind;
	date: IsoDate;
	/** Set when it was a mistake: it stays on record and counts for nothing. */
	voidedOn: IsoDate | null;
	/** The filling of the whole mouth that wrote it; null when told by hand. */
	batchId: string | null;
}

type Marks = readonly ToothMark[];

const activeOn = (marks: Marks, tooth: Tooth) =>
	marks.filter((mark) => mark.tooth === tooth && mark.voidedOn === null);

function has(marks: Marks, tooth: Tooth, condition: ToothCondition): boolean {
	return activeOn(marks, tooth).some((mark) => mark.condition === condition);
}

/** Nothing on record: what is in the mouth is unknown, not "all deciduous". */
export function isBlank(marks: Marks): boolean {
	return marks.every((mark) => mark.voidedOn !== null);
}

export type ToothPresence = "present" | "missing" | "unerupted";

/**
 * Whether a tooth is in the mouth. A permanent one is once marked as erupted; a
 * deciduous one is until marked as missing or as not erupted yet. Neither is ever
 * read from the other: both can be there at once, or none.
 */
export function presenceOf(marks: Marks, tooth: Tooth): ToothPresence {
	if (has(marks, tooth, "missing")) return "missing";
	if (has(marks, tooth, "erupted")) return "present";
	if (!isDeciduous(tooth)) return "unerupted";
	return has(marks, tooth, "unerupted") ? "unerupted" : "present";
}

export const isInMouth = (marks: Marks, tooth: Tooth): boolean =>
	presenceOf(marks, tooth) === "present";

export interface SurfaceState {
	condition: ToothCondition;
	planned: boolean;
}

/** How a tooth stands today, from what was marked on it. */
export interface ToothState {
	presence: ToothPresence;
	extraction: boolean;
	rootCanal: SurfaceState | null;
	/** The last thing marked on each surface. */
	surfaces: Partial<Record<Surface, SurfaceState>>;
	/** The last thing marked, apart from the tooth being there or not. */
	last: ToothCondition | null;
}

/**
 * Example: caries found on the biting surface and then a restoration done there
 * → `surfaces.biting` is the restoration.
 */
export function toothState(marks: Marks, tooth: Tooth): ToothState {
	const state: ToothState = {
		presence: presenceOf(marks, tooth),
		extraction: false,
		rootCanal: null,
		surfaces: {},
		last: null,
	};
	for (const { condition, kind, surfaces } of inOrder(activeOn(marks, tooth))) {
		if (isPresence(condition)) continue;
		const shown = { condition, planned: kind === "planned" };
		state.last = condition;
		if (condition === "extraction") state.extraction = true;
		else if (condition === "root_canal") state.rootCanal = shown;
		else {
			const covered = CONDITIONS[condition].whole ? SURFACES : surfaces;
			for (const surface of covered) state.surfaces[surface] = shown;
		}
	}
	return state;
}

/** By date; those of the same day in the order they came. */
function inOrder(marks: Marks): Marks {
	return [...marks].sort((a, b) => a.date.localeCompare(b.date));
}

/** Example: `"Restauração (oclusal, mesial)"`. */
export function markText({ tooth, condition, surfaces }: ToothMark): string {
	const { label } = CONDITIONS[condition];
	if (surfaces.length === 0) return label;
	const names = surfaces.map((surface) => surfaceName(tooth, surface).toLowerCase());
	return `${label} (${names.join(", ")})`;
}

/** Example: `surfacesText(75, ["biting", "mesial"])` → `"oclusal e mesial"`; none → `""`. */
export function surfacesText(tooth: Tooth, surfaces: readonly Surface[]): string {
	const names = surfaces.map((surface) => surfaceName(tooth, surface).toLowerCase());
	const last = names.pop() ?? "";
	return names.length > 0 ? `${names.join(", ")} e ${last}` : last;
}

/** Example: `"restauração, oclusal e mesial (feito)"`. */
function markSummary({ tooth, condition, surfaces, kind }: ToothMark): string {
	const where = surfaces.length > 0 ? `, ${surfacesText(tooth, surfaces)}` : "";
	const { label } = CONDITIONS[condition];
	return `${label.toLowerCase()}${where} (${MARK_KIND_LABELS[kind].toLowerCase()})`;
}

/**
 * What was marked in a day, to be read: one line for each tooth, by number, with
 * its marks in the order they came, and then the teeth that came or went
 * together, which may be the whole mouth.
 *
 * Example: `["Dente 36: tratamento de canal (feito); coroa (feito)", "Na boca: 11, 21"]`.
 */
export function dayLines(marks: Marks): string[] {
	const byTooth = new Map<Tooth, Set<string>>();
	for (const mark of marks) {
		if (isPresence(mark.condition)) continue;
		const ofTooth = byTooth.get(mark.tooth) ?? new Set();
		byTooth.set(mark.tooth, ofTooth.add(markSummary(mark)));
	}
	const together = (condition: ToothCondition) => {
		const teeth = marks.filter((mark) => mark.condition === condition);
		const numbers = [...new Set(teeth.map(({ tooth }) => tooth))].sort((a, b) => a - b);
		if (numbers.length === 0) return [];
		return [`${CONDITIONS[condition].label}: ${numbers.join(", ")}`];
	};
	return [
		...[...byTooth]
			.sort(([a], [b]) => a - b)
			.map(([tooth, texts]) => `Dente ${tooth}: ${[...texts].join("; ")}`),
		...together("erupted"),
		...together("missing"),
	];
}

/** What counts, by the day it was marked: what the patient's history shows. */
export function dailyMarks<T extends ToothMark>(
	marks: readonly T[],
): { date: IsoDate; marks: T[] }[] {
	const days = new Map<IsoDate, T[]>();
	for (const mark of marks) {
		if (mark.voidedOn !== null) continue;
		const day = days.get(mark.date);
		if (day) day.push(mark);
		else days.set(mark.date, [mark]);
	}
	return [...days].map(([date, ofDay]) => ({ date, marks: ofDay }));
}

/** How the teeth of one place stand; `deciduous` counts only where there is one. */
export interface PlacePresence {
	deciduous: ToothPresence;
	permanent: ToothPresence;
}

/** What to write and what to void for the mouth to be as told. */
export interface MouthChanges {
	add: { tooth: Tooth; condition: ToothCondition }[];
	voided: string[];
}

const TOLD_AS: Record<ToothPresence, ToothCondition> = {
	present: "erupted",
	missing: "missing",
	unerupted: "unerupted",
};
/** What each presence contradicts. That a lost tooth had erupted, for one, stays true. */
const CONTRADICTS: Record<ToothPresence, readonly ToothCondition[]> = {
	present: ["missing"],
	missing: [],
	unerupted: ["missing", "erupted"],
};

function presenceChanges(
	marks: Marks,
	tooth: Tooth,
	wanted: ToothPresence,
): MouthChanges {
	const condition = TOLD_AS[wanted];
	// A permanent tooth is not there until told: nothing to write.
	const isDefault = wanted === "unerupted" && !isDeciduous(tooth);
	return {
		add: isDefault || has(marks, tooth, condition) ? [] : [{ tooth, condition }],
		voided: activeOn(marks, tooth)
			.filter((mark) => CONTRADICTS[wanted].includes(mark.condition))
			.map(({ id }) => id),
	};
}

/** The teeth of a place, named by its permanent tooth, each with how it is to stand. */
function teethAt(
	place: Tooth,
	{ deciduous, permanent }: PlacePresence,
): [Tooth, ToothPresence][] {
	const before = deciduousAt(place);
	return before === null
		? [[place, permanent]]
		: [
				[place, permanent],
				[before, deciduous],
			];
}

/**
 * What changes for one place, named by its permanent tooth, to stand like this.
 *
 * Example: `placeChanges(marks, 41, { deciduous: "present", permanent: "present" })`.
 */
export function placeChanges(
	marks: Marks,
	place: Tooth,
	presence: PlacePresence,
): MouthChanges {
	return joined(
		teethAt(place, presence).map(([tooth, wanted]) =>
			presenceChanges(marks, tooth, wanted),
		),
	);
}

/**
 * The same for the whole mouth; `at` says how each place is to stand. What was told
 * by hand about one tooth weighs more than a filling: a loss stays a loss, and a
 * tooth seen in the mouth only leaves it by being lost.
 */
export function mouthChanges(
	marks: Marks,
	at: (place: Tooth) => PlacePresence,
): MouthChanges {
	const byHand = marks.filter((mark) => mark.batchId === null);
	return joined(
		PLACES.flatMap((place) => teethAt(place, at(place)))
			.filter(([tooth, wanted]) => {
				if (has(byHand, tooth, "missing")) return false;
				return wanted === "missing" || !has(byHand, tooth, "erupted");
			})
			.map(([tooth, wanted]) => presenceChanges(marks, tooth, wanted)),
	);
}

/**
 * The filling of the whole mouth that can still be undone: the last thing done to
 * the chart, and today. Null when there is none.
 */
export function openFilling(
	marks: readonly (ToothMark & { openBatchId: string | null })[],
	today: IsoDate,
): string | null {
	const touched = marks.find(({ openBatchId }) => openBatchId !== null);
	if (!touched) return null;
	const wrote = touched.batchId === touched.openBatchId;
	const day = wrote ? touched.date : touched.voidedOn;
	return day === today ? touched.openBatchId : null;
}

function joined(changes: readonly MouthChanges[]): MouthChanges {
	return {
		add: changes.flatMap(({ add }) => add),
		voided: changes.flatMap(({ voided }) => voided),
	};
}

export const MOUTH_VIEWS = ["today", "deciduous", "permanent"] as const;
export type MouthView = (typeof MOUTH_VIEWS)[number];

/**
 * The teeth to draw in a quadrant (1 to 4), from the midline: each place has one
 * tooth, or the deciduous and the permanent behind it. Of the molars that come
 * after the deciduous ones, today's mouth shows up to the next to erupt.
 */
export function quadrantPlaces(
	marks: Marks,
	quadrant: number,
	view: MouthView,
): Tooth[][] {
	const places = PLACES.filter((place) => Math.floor(place / 10) === quadrant);
	if (view === "permanent") return places.map((place) => [place]);
	const replaced = places.filter((place) => deciduousAt(place) !== null);
	if (view === "deciduous") return replaced.map((place) => [place + 40]);
	const molars = places.filter((place) => deciduousAt(place) === null);
	const next = molars.findIndex((place) => presenceOf(marks, place) === "unerupted");
	return [
		...replaced.map((place) => todayAt(marks, place)),
		...molars.slice(0, next === -1 ? molars.length : next + 1).map((place) => [place]),
	];
}

function todayAt(marks: Marks, place: Tooth): Tooth[] {
	const deciduous = place + 40;
	const hasPermanent = isInMouth(marks, place);
	if (isInMouth(marks, deciduous))
		return hasPermanent ? [deciduous, place] : [deciduous];
	// A baby: the tooth to come there is the deciduous one.
	const isToCome = presenceOf(marks, deciduous) === "unerupted" && !hasPermanent;
	return [isToCome ? deciduous : place];
}

/** Every tooth of a view, in the order they sit: right to left, upper then lower. */
export function teethInOrder(marks: Marks, view: MouthView): Tooth[] {
	const of = (quadrant: number) => quadrantPlaces(marks, quadrant, view);
	return [...of(1).reverse(), ...of(2), ...of(4).reverse(), ...of(3)].flat();
}

/** The first tooth to show: beside the midline, on top. */
export function firstTooth(teeth: readonly Tooth[]): Tooth {
	return teeth.find((tooth) => positionOf(tooth) === 1) ?? 11;
}
