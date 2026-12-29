import { ZodError } from "zod";
import { DomainError } from "../src/core/use-cases/context.ts";

/**
 * What the operator reads about a failure. An error nobody foresaw is named by
 * its type only: its message or stack could quote a record.
 */
function operatorMessage(error: unknown): string {
	if (error instanceof DomainError) return error.message;
	// The input schemas' own sentences, in Portuguese.
	if (error instanceof ZodError) return error.issues[0]?.message ?? "Dados inválidos.";
	const kind = error instanceof Error ? error.name : typeof error;
	return `Falha inesperada (${kind}). O detalhe não é mostrado porque pode conter dados.`;
}

/**
 * Runs a command and ends the process: with its exit code or, for a mistake
 * the operator can fix (no such clinic, a malformed e-mail), with the message and 1. Any other
 * failure ends with 1 and a message without details.
 *
 * Example: `await runCommand(async () => (ok ? 0 : 1))`.
 */
export async function runCommand(command: () => Promise<number>): Promise<never> {
	try {
		process.exit(await command());
	} catch (error) {
		console.error(operatorMessage(error));
		process.exit(1);
	}
}
