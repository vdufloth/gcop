import type { SuiteUser } from "./accounts.ts";

/*
 * The people of the account specs. Changing a password ends the user's other
 * sessions, so no spec does it to the shared users: each flow that changes or
 * guesses a password has a user of its own, all in a clinic of their own.
 */

export const ACCOUNT_CLINIC = { slug: "oficina-conta", name: "Oficina Conta" };

/** A second password every account user may end up with; as invented as the first. */
export const ALTERNATE_PASSWORD = "outra-senha-inventada-456";

export const ACCOUNT_USERS = {
	/** Only refused attempts: the password never changes. */
	refused: { email: "senha-recusada@example.com", name: "Pessoa Recusada" },
	/** Guesses until the per-session limit answers. */
	limited: { email: "senha-limite@example.com", name: "Pessoa Limite" },
} satisfies Record<string, SuiteUser>;

/**
 * How many repetitions of the password change can run side by side:
 * `--repeat-each` runs the copies of a test in parallel workers, and two of
 * them changing the same user's password would end each other's sessions.
 * Beyond this, repeat with `--workers=1`.
 */
const PARALLEL_REPETITIONS = 3;
const PROJECTS = ["desktop", "phone"];
/** The tests that list sessions (specs/account-sessions.spec.ts). */
const SESSION_TESTS = ["um", "outras", "alheia"] as const;

/**
 * The users whose password really changes: one per project and repetition.
 *
 * Example: `changingUser("phone", 1)` → senha-trocada-phone-1@example.com.
 */
export function changingUser(project: string, repetition: number): SuiteUser {
	const copy = repetition % PARALLEL_REPETITIONS;
	return {
		email: `senha-trocada-${project}-${copy}@example.com`,
		name: `Pessoa Troca ${project} ${copy}`,
	};
}

/**
 * The users whose sessions are listed and ended: one per project, repetition
 * and test, for the list of one must not show the browsers of another.
 *
 * Example: `sessionsUser("phone", 1, "um")` → sessoes-um-phone-1@example.com.
 */
export function sessionsUser(
	project: string,
	repetition: number,
	test: (typeof SESSION_TESTS)[number],
): SuiteUser {
	const copy = repetition % PARALLEL_REPETITIONS;
	return {
		email: `sessoes-${test}-${project}-${copy}@example.com`,
		name: `Pessoa Sessões ${test} ${project} ${copy}`,
	};
}

/** Every account user, for the seed. */
export function accountUsers(): SuiteUser[] {
	const copies = Array.from({ length: PARALLEL_REPETITIONS }, (_, copy) => copy);
	const own = PROJECTS.flatMap((project) =>
		copies.flatMap((copy) => [
			changingUser(project, copy),
			...SESSION_TESTS.map((test) => sessionsUser(project, copy, test)),
		]),
	);
	return [...Object.values(ACCOUNT_USERS), ...own];
}
