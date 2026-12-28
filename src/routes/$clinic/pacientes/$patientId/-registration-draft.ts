import { formatCpf, normalizeCpf } from "../../../../core/domain/cpf.ts";
import { isEmailAddress } from "../../../../core/domain/email.ts";
import type {
	GuardianDetails,
	GuardianRelationship,
} from "../../../../core/domain/guardian.ts";
import { formatPhone, normalizePhone } from "../../../../core/domain/phone.ts";
import { formatZipCode, normalizeZipCode } from "../../../../core/domain/zip-code.ts";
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

/** The `id` of a field of a guardian's block. */
export function guardianFieldId(key: string, field: string): string {
	return `guardian-${key}-${field}`;
}

const GUARDIAN_FIELDS = [
	"relationship",
	"name",
	"profession",
	"workplace",
	"cpf",
	"phone",
	"email",
];

/**
 * Where each thing of the input is typed, by its path in it, for what the
 * server refuses (`failureOf`). Guardians go by the order of their blocks.
 *
 * Example: `fieldIds(blocks)["guardians.0.phone"]` → `"guardian-mother-phone"`.
 */
export function fieldIds(blocks: readonly GuardianBlock[]): Record<string, string> {
	const guardians = blocks.flatMap(({ key }, index) =>
		GUARDIAN_FIELDS.map((field) => [
			`guardians.${index}.${field}`,
			guardianFieldId(key, field),
		]),
	);
	return {
		name: "patient-name",
		sex: "patient-sex",
		birthDate: "patient-birth-date",
		cpf: "patient-cpf",
		zipCode: "patient-zip-code",
		address: "patient-address",
		addressNumber: "patient-address-number",
		district: "patient-district",
		city: "patient-city",
		notes: "patient-notes",
		...Object.fromEntries(guardians),
	};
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

/** For `CheckedInput`: a value as it is written, or null when it is wrong. */
const written =
	(normalize: (text: string) => string | null, format: (digits: string) => string) =>
	(text: string): string | null => {
		const digits = normalize(text);
		return digits === null ? null : format(digits);
	};

export const writtenCpf = written(normalizeCpf, formatCpf);
export const writtenPhone = written(normalizePhone, formatPhone);
export const writtenZipCode = written(normalizeZipCode, formatZipCode);
export const writtenEmail = (text: string) => (isEmailAddress(text) ? text : null);
