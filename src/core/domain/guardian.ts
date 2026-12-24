/** Who a guardian is to the patient. */
export const GUARDIAN_RELATIONSHIPS = [
	"mother",
	"father",
	"grandmother",
	"grandfather",
	"aunt",
	"uncle",
	"legal_guardian",
	"other",
	/** Registered with only a name and a phone: nobody said who it is. */
	"unknown",
] as const;

export type GuardianRelationship = (typeof GUARDIAN_RELATIONSHIPS)[number];

/** As the screens call a guardian; one of unknown relationship is just "Responsável". */
export const GUARDIAN_LABELS: Record<GuardianRelationship, string> = {
	mother: "Mãe",
	father: "Pai",
	grandmother: "Avó",
	grandfather: "Avô",
	aunt: "Tia",
	uncle: "Tio",
	legal_guardian: "Responsável legal",
	other: "Outro responsável",
	unknown: "Responsável",
};

/** How many guardians a registration may have. */
export const MAX_GUARDIANS = 6;

export interface GuardianDetails {
	relationship: GuardianRelationship;
	name: string | null;
	profession: string | null;
	workplace: string | null;
	/** Digits only (`normalizeCpf`). */
	cpf: string | null;
	/** Digits only (`normalizePhone`). */
	phone: string | null;
	email: string | null;
	/** The one the clinic talks to: receives the WhatsApp, shows in the lists. */
	isContact: boolean;
}

function isFilled(guardian: GuardianDetails): boolean {
	const { name, profession, workplace, cpf, phone, email } = guardian;
	return [name, profession, workplace, cpf, phone, email].some(
		(value) => value !== null,
	);
}

/**
 * The guardians a form sent, as they are stored: blocks left blank are dropped
 * and, unless one of the others is marked, the first becomes the contact. So
 * there is exactly one contact, or no guardian at all.
 *
 * Example: `filledGuardians([blankMotherMarkedAsContact, father])` →
 * `[{ ...father, isContact: true }]`.
 */
export function filledGuardians<Guardian extends GuardianDetails>(
	guardians: readonly Guardian[],
): Guardian[] {
	const filled = guardians.filter(isFilled);
	const marked = filled.findIndex((guardian) => guardian.isContact);
	const contact = Math.max(marked, 0);
	return filled.map((guardian, index) => ({
		...guardian,
		isContact: index === contact,
	}));
}
