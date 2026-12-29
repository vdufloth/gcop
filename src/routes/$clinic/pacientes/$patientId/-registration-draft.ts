import {
	GUARDIAN_LABELS,
	type GuardianDetails,
	type GuardianRelationship,
} from "../../../../core/domain/guardian.ts";
import type { PatientSex } from "../../../../core/ports/index.ts";
import type { UpdatePatientInput } from "../../../../core/use-cases/patients.ts";

/** What "Editar cadastro" shows and sends, apart from the components. */

export const SEX_LABELS: Record<PatientSex, string> = {
	female: "Feminino",
	male: "Masculino",
};

/** One block of guardian fields in the form. */
export interface GuardianBlock {
	/** Prefix of its fields' names, unique in the form. */
	key: string;
	relationship: GuardianRelationship;
	/** The mother's and the father's blocks are always there, filled in or not. */
	fixed: boolean;
	/** Just added by the person, who goes on typing in it. */
	added?: boolean;
	/** What was registered; absent in a blank block. */
	guardian?: GuardianDetails;
}

/**
 * The blocks the form opens with: "Mãe" and "Pai" always, and one for each other
 * guardian. One registered without a relationship comes first, to be sorted out.
 */
export function guardianBlocks(guardians: readonly GuardianDetails[]): GuardianBlock[] {
	const mother = guardians.find((each) => each.relationship === "mother");
	const father = guardians.find((each) => each.relationship === "father");
	const others = guardians
		.filter((each) => each !== mother && each !== father)
		.map((guardian, index) => ({
			key: `registered${index}`,
			relationship: guardian.relationship,
			fixed: false,
			guardian,
		}));
	return [
		...others.filter((block) => block.relationship === "unknown"),
		{ key: "mother", relationship: "mother", fixed: true, guardian: mother },
		{ key: "father", relationship: "father", fixed: true, guardian: father },
		...others.filter((block) => block.relationship !== "unknown"),
	];
}

/** The block of the contact; with no guardian registered, the first one. */
export function contactBlock(blocks: readonly GuardianBlock[]): string {
	const contact = blocks.find((block) => block.guardian?.isContact) ?? blocks[0];
	return contact?.key ?? "";
}

/**
 * What each block is called, by its key: "Mãe", "Pai" and "Outro responsável",
 * numbered when there is more than one.
 */
export function blockTitles(blocks: readonly GuardianBlock[]): Record<string, string> {
	const others = blocks.filter((block) => !block.fixed);
	return Object.fromEntries(
		blocks.map((block) => {
			if (block.fixed) return [block.key, GUARDIAN_LABELS[block.relationship]];
			const number = others.length > 1 ? ` ${others.indexOf(block) + 1}` : "";
			return [block.key, `Outro responsável${number}`];
		}),
	);
}

/** The `id` of a field of a guardian's block. */
export function guardianFieldId(key: string, field: string): string {
	return `guardian-${key}-${field}`;
}

const GUARDIAN_FIELDS = {
	relationship: "Parentesco",
	name: "Nome",
	profession: "Profissão",
	workplace: "Local de trabalho",
	cpf: "CPF",
	phone: "Celular",
	email: "E-mail",
};

/** Where each thing of the patient is typed, and what it is called. */
const PATIENT_FIELDS = {
	name: { id: "patient-name", label: "Nome" },
	sex: { id: "patient-sex", label: "Sexo" },
	birthDate: { id: "patient-birth-date", label: "Data de nascimento" },
	cpf: { id: "patient-cpf", label: "CPF" },
	zipCode: { id: "patient-zip-code", label: "CEP" },
	address: { id: "patient-address", label: "Endereço" },
	addressNumber: { id: "patient-address-number", label: "Número" },
	district: { id: "patient-district", label: "Bairro" },
	city: { id: "patient-city", label: "Cidade" },
};
const NOTES = { id: "patient-notes", label: "Observações" };

/**
 * Where each thing of the input is typed, by its path in it, for what the
 * server refuses (`failureOf`). Guardians go by the order of their blocks.
 *
 * Example: `fieldIds(blocks)["guardians.0.phone"]` → `"guardian-mother-phone"`.
 */
export function fieldIds(blocks: readonly GuardianBlock[]): Record<string, string> {
	const guardians = blocks.flatMap(({ key }, index) =>
		Object.keys(GUARDIAN_FIELDS).map((field) => [
			`guardians.${index}.${field}`,
			guardianFieldId(key, field),
		]),
	);
	const patient = Object.entries({ ...PATIENT_FIELDS, notes: NOTES });
	return {
		...Object.fromEntries(patient.map(([field, { id }]) => [field, id])),
		...Object.fromEntries(guardians),
	};
}

/**
 * What to call each field when it is not in sight, by its `id`: whose it is and
 * its label, in the order of the screen.
 *
 * Example: `fieldNames(blocks)["guardian-mother-cpf"]` → `"Mãe, CPF"`.
 */
export function fieldNames(blocks: readonly GuardianBlock[]): Record<string, string> {
	const titles = blockTitles(blocks);
	return Object.fromEntries([
		...Object.values(PATIENT_FIELDS).map(({ id, label }) => [id, `Paciente, ${label}`]),
		...blocks.flatMap(({ key }) =>
			Object.entries(GUARDIAN_FIELDS).map(([field, label]) => [
				guardianFieldId(key, field),
				`${titles[key]}, ${label}`,
			]),
		),
		[NOTES.id, NOTES.label],
	]);
}

/** Whether a guardian's block has something typed; the relationship alone is nothing. */
export function isBlockWritten(form: FormData, key: string): boolean {
	return Object.keys(GUARDIAN_FIELDS).some(
		(field) =>
			field !== "relationship" && String(form.get(`${key}.${field}`) ?? "").trim(),
	);
}

/** The form as the use case takes it (which trims, checks and drops blanks). */
export function registrationOf(
	form: FormData,
	blocks: readonly GuardianBlock[],
	contactKey: string,
): Omit<UpdatePatientInput, "id" | "version" | "allowDuplicate"> {
	const text = (name: string) => String(form.get(name) ?? "");
	return {
		name: text("name"),
		sex: text("sex") as PatientSex | "",
		birthDate: text("birthDate"),
		cpf: text("cpf"),
		zipCode: text("zipCode"),
		address: text("address"),
		addressNumber: text("addressNumber"),
		district: text("district"),
		city: text("city"),
		notes: text("notes"),
		guardians: blocks.map(({ key, relationship, fixed }) => ({
			relationship: fixed
				? relationship
				: (text(`${key}.relationship`) as GuardianRelationship),
			name: text(`${key}.name`),
			profession: text(`${key}.profession`),
			workplace: text(`${key}.workplace`),
			cpf: text(`${key}.cpf`),
			phone: text(`${key}.phone`),
			email: text(`${key}.email`),
			isContact: key === contactKey,
		})),
	};
}

/**
 * The guardian marked as contact was left blank while another one is filled in.
 * Saving would hand the contact to the other, against what the person chose.
 */
export function isContactBlank(guardians: UpdatePatientInput["guardians"]): boolean {
	const isBlank = ({
		relationship: _relationship,
		isContact: _isContact,
		...texts
	}: UpdatePatientInput["guardians"][number]) =>
		Object.values(texts).every((text) => !text?.trim());
	return (
		guardians.some((each) => each.isContact && isBlank(each)) &&
		!guardians.every(isBlank)
	);
}
