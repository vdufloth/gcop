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

/** Every account user, for the seed. */
export function accountUsers(): SuiteUser[] {
	const changing = PROJECTS.flatMap((project) =>
		Array.from({ length: PARALLEL_REPETITIONS }, (_, copy) =>
			changingUser(project, copy),
		),
	);
	return [...Object.values(ACCOUNT_USERS), ...changing];
}
