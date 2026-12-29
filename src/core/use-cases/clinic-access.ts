import { z } from "zod";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "../domain/account.ts";
import { CLINIC_DEFAULTS, isClinicSlug } from "../domain/clinic.ts";
import { newId } from "../domain/id.ts";
import { clinicOfReturnPath, returnPath } from "../domain/return-path.ts";
import { compareNames } from "../domain/text.ts";
import type {
	AccessStore,
	Clinic,
	NewAccount,
	Repositories,
	UserClinic,
} from "../ports/index.ts";
import { DomainError } from "./context.ts";
import { seedDefaultChart } from "./expense-categories.ts";
import { recordName } from "./shared.ts";

export const grantClinicAccessInput = z.object({
	email: z
		.string({ error: "Informe o e-mail." })
		.trim()
		.toLowerCase()
		.pipe(z.email("E-mail inválido.")),
	name: recordName,
	clinicSlug: z
		.string({ error: "Informe o endereço da clínica." })
		.refine(
			isClinicSlug,
			"O endereço da clínica aceita letras minúsculas, números e hífens (até 80 caracteres).",
		),
	/** Used only when the clinic is created; default: the slug. */
	clinicName: recordName.optional(),
	role: z.enum(["owner", "admin"], { error: "Papel inválido: use owner ou admin." }),
});

export type GrantClinicAccessInput = z.input<typeof grantClinicAccessInput>;
type AccessGrant = z.output<typeof grantClinicAccessInput>;

export interface ClinicAccessResult {
	clinicSlug: string;
	email: string;
	clinicCreated: boolean;
	accountCreated: boolean;
	/** False when the user already had access. */
	accessGranted: boolean;
}

/** The clinics a signed-in user can open, by name. */
export async function listUserClinics(
	repos: Pick<Repositories, "clinics">,
	userId: string,
): Promise<UserClinic[]> {
	const clinics = await repos.clinics.listForUser(userId);
	return clinics.sort((a, b) => compareNames(a.name, b.name));
}

/**
 * Where a user goes right after signing in (or on opening the login page
 * already signed in): the page they had asked for (`/login?redirect=…`) when
 * it is a screen of one of their clinics, or `/` (their clinic, or "no clinic").
 * See `core/domain/return-path.ts` for what is accepted.
 *
 * An exception to "every use case starts with `schema.parse(rawInput)`": the
 * address is checked by `returnPath`, which never throws; anything it does not
 * accept lands on `/` instead of being reported as invalid.
 *
 * Example: `await landingAfterSignIn(repos, "user-1", "/exemplo/resumo")` → `"/exemplo/resumo"`.
 */
export async function landingAfterSignIn(
	repos: Pick<Repositories, "clinics">,
	userId: string,
	rawRedirect: unknown,
): Promise<string> {
	const clinics = await repos.clinics.listForUser(userId);
	return returnPath(
		rawRedirect,
		clinics.map((clinic) => clinic.slug),
	);
}

/**
 * `landingAfterSignIn` plus the clinic that landing opens: the clinic of the
 * page asked for, or, for `/`, the clinic `/` opens (the first by name).
 * Null when the user has no clinic. The login remembers it ("last clinic"),
 * so the next login shows that clinic's name, logo and theme.
 *
 * Example: `await signInLanding(repos, "user-1", undefined)` →
 * `{ landing: "/", clinicSlug: "exemplo" }`.
 */
export async function signInLanding(
	repos: Pick<Repositories, "clinics">,
	userId: string,
	rawRedirect: unknown,
): Promise<{ landing: string; clinicSlug: string | null }> {
	const clinics = await listUserClinics(repos, userId);
	const landing = returnPath(
		rawRedirect,
		clinics.map((clinic) => clinic.slug),
	);
	return {
		landing,
		clinicSlug: clinicOfReturnPath(landing) ?? clinics[0]?.slug ?? null,
	};
}

function assertPassword(password: string): void {
	const length = password.length;
	if (length >= PASSWORD_MIN_LENGTH && length <= PASSWORD_MAX_LENGTH) return;
	throw new DomainError(
		"invalid",
		`A senha deve ter entre ${PASSWORD_MIN_LENGTH} e ${PASSWORD_MAX_LENGTH} caracteres (recebida: ${length}).`,
	);
}

async function findOrCreateClinic(
	repos: Pick<Repositories, "clinics" | "chartOfAccounts">,
	grant: AccessGrant,
): Promise<{ clinic: Clinic; created: boolean }> {
	const existing = await repos.clinics.findBySlug(grant.clinicSlug);
	if (existing) return { clinic: existing, created: false };
	const clinic: Clinic = {
		id: newId(),
		slug: grant.clinicSlug,
		name: grant.clinicName ?? grant.clinicSlug,
		...CLINIC_DEFAULTS,
	};
	await repos.clinics.insert(clinic);
	await seedDefaultChart(repos, clinic.id);
	return { clinic, created: true };
}

/**
 * Gives a person access to a clinic, creating the clinic (with the default
 * parameters) and the sign-in account when they do not exist yet. Running it
 * again changes nothing.
 *
 * The password is asked for (`readPassword`) only when the account is new, and
 * is checked before anything is written: whoever types it holds no
 * transaction open. The account, the clinic and the membership are written
 * together or not at all: a failure never leaves an account without a clinic.
 *
 * Example: `grantClinicAccess(store, { email: "pessoa@example.test",
 * name: "Pessoa Teste", clinicSlug: "exemplo", role: "owner" }, readPassword)`.
 */
export async function grantClinicAccess(
	store: AccessStore,
	rawInput: unknown,
	readPassword: () => Promise<string>,
): Promise<ClinicAccessResult> {
	const grant = grantClinicAccessInput.parse(rawInput);
	const known = await store.accounts.findUserIdByEmail(grant.email);
	const person = known ?? (await askAccount(grant, readPassword));
	const isNew = typeof person !== "string";

	return store.transaction(async ({ accounts, repos }) => {
		const { clinic, created } = await findOrCreateClinic(repos, grant);
		const userId = isNew ? await accounts.register(person) : person;
		const hasAccess = (await repos.clinics.roleOf(clinic.id, userId)) !== null;
		if (!hasAccess) await repos.clinics.addMember(clinic.id, userId, grant.role);
		return {
			clinicSlug: clinic.slug,
			email: grant.email,
			clinicCreated: created,
			accountCreated: isNew,
			accessGranted: !hasAccess,
		};
	});
}

/** The account to create, with a password already checked. */
async function askAccount(
	grant: AccessGrant,
	readPassword: () => Promise<string>,
): Promise<NewAccount> {
	const password = await readPassword();
	assertPassword(password);
	return { email: grant.email, name: grant.name, password };
}
