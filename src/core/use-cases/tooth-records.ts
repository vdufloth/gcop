import { z } from "zod";
import { EARLIEST_RECORD_DATE, formatDate, type IsoDate } from "../domain/dates.ts";
import { newId } from "../domain/id.ts";
import { usualPresence } from "../domain/odontogram/eruption.ts";
import {
	CONDITIONS,
	isBlank,
	isToldByPlace,
	MARK_KINDS,
	type MouthChanges,
	mouthChanges,
	openFilling,
	type PlacePresence,
	placeChanges,
	presenceOf,
	TOOTH_CONDITIONS,
	type ToothMark,
} from "../domain/odontogram/marks.ts";
import {
	isDeciduous,
	isTooth,
	positionOf,
	SURFACES,
	type Tooth,
} from "../domain/odontogram/teeth.ts";
import { monthsOld } from "../domain/patient.ts";
import type { Patient, Repositories, ToothRecordListItem } from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import { clientId, isoDate, linkable, recordId } from "./shared.ts";

type WriteRepos = Pick<Repositories, "transaction">;

const tooth = z
	.number({ error: "Escolha um dente." })
	.refine(isTooth, "Este dente não existe.");

const presence = z.enum(["present", "missing", "unerupted"], {
	error: "Diga o que há nesta posição.",
});

export const patientTeethInput = z.object({ patientId: recordId });
export const addToothMarkInput = z.object({
	id: clientId,
	patientId: recordId,
	date: isoDate,
	tooth,
	surfaces: z.array(z.enum(SURFACES, { error: "Esta face não existe." })),
	condition: z.enum(TOOTH_CONDITIONS, { error: "Escolha a condição." }),
	kind: z.enum(MARK_KINDS, { error: "Escolha o tipo da marcação." }),
});
export const voidToothMarkInput = z.object({ id: recordId });
export const setPlaceInput = z.object({
	patientId: recordId,
	/** The permanent tooth of the place. */
	place: tooth.refine((value) => !isDeciduous(value), "Informe o dente permanente."),
	deciduous: presence,
	permanent: presence,
});
export const MOUTH_FILLINGS = ["deciduous", "usual", "permanent"] as const;
export type MouthFilling = (typeof MOUTH_FILLINGS)[number];
export const fillMouthInput = z.object({
	patientId: recordId,
	batchId: recordId,
	filling: z.enum(MOUTH_FILLINGS, { error: "Escolha como preencher a boca." }),
});
export const undoFillInput = z.object({ patientId: recordId, batchId: recordId });

export type PatientTeethInput = z.input<typeof patientTeethInput>;
export type AddToothMarkInput = z.input<typeof addToothMarkInput>;
export type VoidToothMarkInput = z.input<typeof voidToothMarkInput>;
export type SetPlaceInput = z.input<typeof setPlaceInput>;
export type FillMouthInput = z.input<typeof fillMouthInput>;
export type UndoFillInput = z.input<typeof undoFillInput>;

/** Everything marked on the patient's teeth, voided marks included, oldest first. */
export async function listToothMarks(
	repos: Pick<Repositories, "toothRecords">,
	context: ClinicContext,
	rawInput: unknown,
): Promise<ToothRecordListItem[]> {
	const { patientId } = patientTeethInput.parse(rawInput);
	return repos.toothRecords.listOf(context.clinic.id, patientId);
}

/** The patient whose teeth are about to change: of the clinic, and active. */
async function patientOf(
	tx: Repositories,
	context: ClinicContext,
	patientId: string,
): Promise<Patient> {
	return linkable(await tx.patients.findById(context.clinic.id, patientId), false, {
		missing: "Paciente não encontrado.",
		inactive: "Paciente inativo. Reative-o para alterar o odontograma.",
	});
}

function assertMarkDate(date: IsoDate, today: IsoDate): void {
	if (date >= EARLIEST_RECORD_DATE && date <= today) return;
	throw new DomainError(
		"invalid",
		`A data da marcação deve ficar entre ${formatDate(EARLIEST_RECORD_DATE)} e hoje.`,
	);
}

/** The surfaces to store: none when the condition is of the whole tooth. */
function surfacesOf({
	condition,
	surfaces,
}: z.output<typeof addToothMarkInput>): (typeof SURFACES)[number][] {
	if (CONDITIONS[condition].whole) return [];
	if (surfaces.length === 0) {
		throw new DomainError("invalid", "Escolha em que face do dente é a marcação.");
	}
	return SURFACES.filter((surface) => surfaces.includes(surface));
}

/**
 * Marks something on a tooth of the mouth. Whether a tooth erupted is told by
 * place (`setPlace`), not here. Idempotent on `id`, like every create.
 *
 * Example: `addToothMark(repos, context, { patientId, date, tooth: 75,
 * surfaces: ["biting"], condition: "caries", kind: "found" })` → `{ id }`.
 */
export async function addToothMark(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<{ id: string }> {
	const input = addToothMarkInput.parse(rawInput);
	const { patientId, date, condition, kind } = input;
	const surfaces = surfacesOf(input);
	assertMarkDate(date, context.today);
	if (isToldByPlace(condition) || !CONDITIONS[condition].kinds.includes(kind)) {
		throw new DomainError("invalid", "Esta marcação não existe para esta condição.");
	}
	const id = input.id ?? newId();
	await repos.transaction(async (tx) => {
		if (input.id && (await tx.toothRecords.findById(context.clinic.id, id))) return;
		await patientOf(tx, context, patientId);
		const marks = await tx.toothRecords.listOf(context.clinic.id, patientId);
		assertFilled(marks);
		assertCanMark(presenceOf(marks, input.tooth), input);
		assertIsNew(marks, { ...input, surfaces });
		await tx.toothRecords.closeBatches(context.clinic.id, patientId);
		await tx.toothRecords.insert(context.clinic.id, [
			{
				id,
				patientId,
				date,
				tooth: input.tooth,
				surfaces,
				condition,
				kind,
				batchId: null,
				openBatchId: null,
				createdBy: context.userId,
			},
		]);
	});
	return { id };
}

/** A second tap on "Registrar marcação" must not leave the same thing twice. */
function assertIsNew(
	marks: readonly ToothRecordListItem[],
	mark: Pick<ToothMark, "tooth" | "date" | "condition" | "kind" | "surfaces">,
): void {
	const isSame = (other: ToothMark) =>
		other.voidedOn === null &&
		other.tooth === mark.tooth &&
		other.date === mark.date &&
		other.condition === mark.condition &&
		other.kind === mark.kind &&
		other.surfaces.join() === mark.surfaces.join();
	if (!marks.some(isSame)) return;
	throw new DomainError("invalid", "Esta marcação já está registrada neste dia.");
}

/** One tooth told on a blank chart would make the others look told as well. */
function assertFilled(marks: readonly ToothRecordListItem[]): void {
	if (!isBlank(marks)) return;
	throw new DomainError(
		"invalid",
		"Odontograma ainda não preenchido. Comece pelo que há na boca hoje.",
	);
}

/** Only a tooth of the mouth is marked; one that never came can be told as missing. */
function assertCanMark(
	presence: ReturnType<typeof presenceOf>,
	{ tooth: marked, condition }: { tooth: Tooth; condition: string },
): void {
	if (presence === "present") return;
	if (presence === "unerupted" && condition === "missing") return;
	throw new DomainError(
		"invalid",
		`O dente ${marked} não está na boca. Diga antes o que há nesta posição.`,
	);
}

/** Voids a mark made by mistake: it stays on record, struck out, and stops counting. */
export async function voidToothMark(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id } = voidToothMarkInput.parse(rawInput);
	await repos.transaction(async (tx) => {
		const mark = await tx.toothRecords.findById(context.clinic.id, id);
		if (!mark) throw new DomainError("not_found", "Marcação não encontrada.");
		if (mark.voidedOn !== null) return;
		await patientOf(tx, context, mark.patientId);
		await tx.toothRecords.closeBatches(context.clinic.id, mark.patientId);
		await tx.toothRecords.void(context.clinic.id, [id], voidingBy(context, null));
	});
}

const voidingBy = (context: ClinicContext, batchId: string | null) => ({
	voidedOn: context.today,
	voidedBy: context.userId,
	openBatchId: batchId,
});

async function applyChanges(
	tx: Repositories,
	context: ClinicContext,
	{ patientId, batchId }: { patientId: string; batchId: string | null },
	{ add, voided }: MouthChanges,
): Promise<void> {
	if (add.length + voided.length === 0) return;
	const clinicId = context.clinic.id;
	await tx.toothRecords.closeBatches(clinicId, patientId);
	await tx.toothRecords.void(clinicId, voided, voidingBy(context, batchId));
	await tx.toothRecords.insert(
		clinicId,
		add.map((change) => ({
			...change,
			id: newId(),
			patientId,
			date: context.today,
			surfaces: [],
			kind: "found" as const,
			batchId,
			openBatchId: batchId,
			createdBy: context.userId,
		})),
	);
}

/**
 * Tells what is in the mouth at one place today: the deciduous tooth, the
 * permanent one, both or none. What it contradicts is voided. Telling the same
 * again changes nothing.
 *
 * Example: `setPlace(repos, context, { patientId, place: 41,
 * deciduous: "present", permanent: "unerupted" })`.
 */
export async function setPlace(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { patientId, place, deciduous, permanent } = setPlaceInput.parse(rawInput);
	await repos.transaction(async (tx) => {
		await patientOf(tx, context, patientId);
		const marks = await tx.toothRecords.listOf(context.clinic.id, patientId);
		assertFilled(marks);
		const changes = placeChanges(marks, place, { deciduous, permanent });
		await applyChanges(tx, context, { patientId, batchId: null }, changes);
	});
}

/** What each place holds under a filling of the whole mouth. */
function presenceBy(
	filling: MouthFilling,
	{ birthDate }: Patient,
	today: IsoDate,
): (place: Tooth) => PlacePresence {
	if (filling === "deciduous") {
		return () => ({ deciduous: "present", permanent: "unerupted" });
	}
	if (filling === "permanent") {
		// Up to the second molar: the third is told by hand.
		return (place) => ({
			deciduous: "missing",
			permanent: positionOf(place) <= 7 ? "present" : "unerupted",
		});
	}
	if (birthDate === null || birthDate > today) {
		throw new DomainError(
			"invalid",
			"Informe a data de nascimento no cadastro para preencher pela idade.",
		);
	}
	const months = monthsOld(birthDate, today);
	return (place) => usualPresence(place, months);
}

/**
 * Fills the whole mouth at once: only deciduous teeth, what is usual at the
 * patient's age, or every permanent tooth. What was told by hand stays
 * (`mouthChanges`). Everything it does carries `batchId`, for `undoFill`;
 * repeated, or with nothing to change, it does nothing.
 */
export async function fillMouth(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { patientId, batchId, filling } = fillMouthInput.parse(rawInput);
	await repos.transaction(async (tx) => {
		const patient = await patientOf(tx, context, patientId);
		const marks = await tx.toothRecords.listOf(context.clinic.id, patientId);
		const isRepeated = marks.some(
			(mark) => mark.batchId === batchId || mark.openBatchId === batchId,
		);
		if (isRepeated) return;
		const at = presenceBy(filling, patient, context.today);
		await applyChanges(tx, context, { patientId, batchId }, mouthChanges(marks, at));
	});
}

/**
 * Takes back a filling of the whole mouth, as if it had not been done. Only on
 * the same day and while nothing else changed on the chart (`openFilling`).
 */
export async function undoFill(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { patientId, batchId } = undoFillInput.parse(rawInput);
	await repos.transaction(async (tx) => {
		await patientOf(tx, context, patientId);
		const marks = await tx.toothRecords.listOf(context.clinic.id, patientId);
		if (openFilling(marks, context.today) !== batchId) {
			throw new DomainError(
				"locked",
				"O odontograma já mudou depois deste preenchimento. Ajuste dente por dente.",
			);
		}
		await tx.toothRecords.undoBatch(context.clinic.id, patientId, batchId);
	});
}
