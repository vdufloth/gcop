import { beforeEach, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import { addDays } from "../domain/dates.ts";
import { newId } from "../domain/id.ts";
import { isBlank, isInMouth, presenceOf } from "../domain/odontogram/marks.ts";
import type { ClinicContext } from "./context.ts";
import {
	createPatient,
	deletePatient,
	getPatient,
	setPatientActive,
} from "./patients.ts";
import {
	addToothMark,
	fillMouth,
	listToothMarks,
	setPlace,
	undoFill,
	voidToothMark,
} from "./tooth-records.ts";

let app: TestApp;
let context: ClinicContext;
let patientId: string;

async function patient(name: string, birthDate?: string): Promise<string> {
	const made = await createPatient(app.repos, context, { name, birthDate });
	if (made.status !== "created") throw new Error("not created");
	return made.id;
}

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	patientId = await patient("Paciente Teste", "2021-01-10");
});

const marks = (as = context) => listToothMarks(app.repos, as, { patientId });
const fill = (filling: string, batchId = newId()) =>
	fillMouth(app.repos, context, { patientId, batchId, filling });
/** What was marked, apart from what a filling wrote. */
const byHand = async () => (await marks()).filter((mark) => mark.batchId === null);
const add = (changes = {}, as = context) =>
	addToothMark(app.repos, as, {
		patientId,
		date: "2027-03-15",
		tooth: 75,
		surfaces: ["biting"],
		condition: "caries",
		kind: "found",
		...changes,
	});
const place = (changes = {}, as = context) =>
	setPlace(app.repos, as, {
		patientId,
		place: 41,
		deciduous: "present",
		permanent: "present",
		...changes,
	});

describe("a mark", () => {
	beforeEach(() => fill("deciduous"));

	it("is stored with who made it, once for the same id", async () => {
		const id = newId();
		await add({ id, surfaces: ["mesial", "biting", "mesial"] });
		await add({ id });
		expect(await byHand()).toMatchObject([
			{ id, tooth: 75, surfaces: ["biting", "mesial"], authorName: "Pessoa user-1" },
		]);
	});

	it("is refused when the same one is there on that day", async () => {
		await add();
		await expect(add()).rejects.toThrow("já está registrada");
		await add({ date: "2027-03-14" });
		await add({ surfaces: ["mesial"] });
		expect(await byHand()).toHaveLength(3);
	});

	it("needs a surface, unless it is about the whole tooth", async () => {
		await expect(add({ surfaces: [] })).rejects.toThrow("Escolha em que face");
		await add({ condition: "crown", kind: "done" });
		expect((await byHand())[0]?.surfaces).toEqual([]);
	});

	it("is refused for what does not exist", async () => {
		await expect(add({ tooth: 56 })).rejects.toThrow("não existe");
		await expect(add({ kind: "planned" })).rejects.toThrow("não existe");
		await expect(add({ condition: "erupted" })).rejects.toThrow("não existe");
		await expect(add({ date: "2027-03-16" })).rejects.toThrow("e hoje");
	});

	it("is refused on a tooth that is not in the mouth, except as missing", async () => {
		await expect(add({ tooth: 16 })).rejects.toThrow("não está na boca");
		await add({ tooth: 12, condition: "missing" });
		await expect(add({ tooth: 12, condition: "missing" })).rejects.toThrow(
			"não está na boca",
		);
	});

	it("made by mistake is voided and stays on record, with who voided it", async () => {
		const { id } = await add();
		await voidToothMark(app.repos, context, { id });
		expect(await byHand()).toMatchObject([
			{ voidedOn: "2027-03-15", voidedByName: "Pessoa user-1" },
		]);
	});
});

describe("a chart nobody filled", () => {
	it("takes neither a mark nor a place: the other teeth would look told", async () => {
		await expect(add()).rejects.toThrow("ainda não preenchido");
		await expect(place()).rejects.toThrow("ainda não preenchido");
		expect(await marks()).toEqual([]);
	});
});

describe("a place", () => {
	beforeEach(() => fill("deciduous"));

	it("holds the deciduous and the permanent tooth together, then only one", async () => {
		await place();
		let now = await marks();
		expect([isInMouth(now, 81), isInMouth(now, 41)]).toEqual([true, true]);
		await place({ deciduous: "missing" });
		now = await marks();
		expect([isInMouth(now, 81), isInMouth(now, 41)]).toEqual([false, true]);
		const before = now.length;
		await place({ deciduous: "missing" });
		expect(await marks()).toHaveLength(before);
	});
});

describe("filling the whole mouth", () => {
	const undo = (batchId: string, as = context) =>
		undoFill(app.repos, as, { patientId, batchId });
	const teeth = async () => {
		const now = await marks();
		const all = [11, 16, 18, 31, 55, 71].filter((tooth) => isInMouth(now, tooth));
		return { blank: isBlank(now), all };
	};

	it("puts what was told, and keeps what was marked", async () => {
		await fill("deciduous");
		expect(await teeth()).toEqual({ blank: false, all: [55, 71] });
		await add({ tooth: 55 });
		// Six years old.
		await fill("usual");
		expect((await teeth()).all).toEqual([16, 31, 55]);
		await fill("permanent");
		expect((await teeth()).all).toEqual([11, 16, 31]);
		expect((await marks()).some((mark) => mark.condition === "caries")).toBe(true);
	});

	it("keeps a loss told by hand", async () => {
		await fill("permanent");
		await add({ tooth: 46, surfaces: [], condition: "missing", kind: "done" });
		await place({ place: 12, deciduous: "missing", permanent: "unerupted" });
		await add({ tooth: 12, surfaces: [], condition: "missing" });
		await fill("usual");
		await fill("permanent");
		const now = await marks();
		expect([presenceOf(now, 46), presenceOf(now, 12)]).toEqual(["missing", "missing"]);
	});

	it("is undone as if it had not been done", async () => {
		await fill("deciduous");
		await place();
		const before = await marks();
		const batchId = newId();
		await fill("permanent", batchId);
		await fill("permanent", batchId);
		await undo(batchId);
		expect(await marks()).toEqual(before);
		await expect(undo(batchId)).rejects.toMatchObject({ code: "locked" });
	});

	it("is still undone after another one that had nothing to change", async () => {
		const batchId = newId();
		await fill("deciduous", batchId);
		await fill("deciduous");
		await undo(batchId);
		expect(await marks()).toEqual([]);
	});

	it("is not undone on another day, nor after any change", async () => {
		await fill("deciduous");
		await place();
		const batchId = newId();
		await fill("permanent", batchId);
		const later = { ...context, today: addDays(context.today, 1) };
		await expect(undo(batchId, later)).rejects.toMatchObject({ code: "locked" });
		// A change that only voids: nothing new on record.
		await place({ deciduous: "missing", permanent: "unerupted" });
		await expect(undo(batchId)).rejects.toMatchObject({ code: "locked" });
	});

	it("needs the birth date to go by the age", async () => {
		patientId = await patient("Sem Nascimento");
		await expect(fill("usual")).rejects.toThrow("data de nascimento");
	});
});

describe("the patient and the clinic", () => {
	beforeEach(() => fill("deciduous"));

	it("keeps the patient from being deleted", async () => {
		await add();
		expect(await getPatient(app.repos, context, { id: patientId })).toMatchObject({
			deletable: false,
		});
		await expect(deletePatient(app.repos, context, { id: patientId })).rejects.toThrow(
			"odontograma",
		);
	});

	it("changes nothing on an inactive patient", async () => {
		const { id } = await add();
		await setPatientActive(app.repos, context, { id: patientId, active: false });
		await expect(add()).rejects.toThrow("Paciente inativo");
		await expect(place()).rejects.toThrow("Paciente inativo");
		await expect(voidToothMark(app.repos, context, { id })).rejects.toThrow(
			"Paciente inativo",
		);
	});

	it("is out of reach of another clinic", async () => {
		const { id } = await add();
		const other = await app.seedClinic("outra", "user-2");
		expect(await marks(other)).toEqual([]);
		await expect(add({}, other)).rejects.toThrow("Paciente não encontrado");
		await expect(place({}, other)).rejects.toThrow("Paciente não encontrado");
		await expect(voidToothMark(app.repos, other, { id })).rejects.toMatchObject({
			code: "not_found",
		});
		expect((await byHand())[0]?.voidedOn).toBeNull();
	});
});
