import { DomainError } from "../../core/use-cases/context.ts";

/** Constraint violations as the SQLite driver reports them (`error.code`). */
const VIOLATION_CODES = {
	unique: ["SQLITE_CONSTRAINT_UNIQUE", "SQLITE_CONSTRAINT_PRIMARYKEY"],
	// ON DELETE RESTRICT is reported as a "trigger" violation.
	foreignKey: ["SQLITE_CONSTRAINT_FOREIGNKEY", "SQLITE_CONSTRAINT_TRIGGER"],
} as const;

type Violation = keyof typeof VIOLATION_CODES;

/** The driver's error code, whether or not the query builder wrapped the error. */
function driverCodeOf(error: unknown): string | null {
	let current: unknown = error;
	for (let depth = 0; depth < 5 && current instanceof Error; depth += 1) {
		const code = (current as Error & { code?: unknown }).code;
		if (typeof code === "string") return code;
		current = current.cause;
	}
	return null;
}

function isViolation(error: unknown, violation: Violation): boolean {
	const code = driverCodeOf(error);
	return (
		code !== null && (VIOLATION_CODES[violation] as readonly string[]).includes(code)
	);
}

/**
 * Runs a write and turns a constraint violation of the given kind into a
 * `DomainError("invalid", message)`: when two requests race past the checks of
 * a use case, the loser gets a message to show, not a crash. `field`: what of
 * the input the message is about (`DomainError.field`).
 *
 * Example: `await rejecting("unique", "Já existe um parceiro com esse nome.",
 * () => db.insert(partners).values(row), "name")`.
 */
export async function rejecting(
	violation: Violation,
	message: string,
	write: () => PromiseLike<unknown>,
	field?: string,
): Promise<void> {
	try {
		await write();
	} catch (error) {
		if (isViolation(error, violation)) {
			throw new DomainError("invalid", message, field);
		}
		throw error;
	}
}
