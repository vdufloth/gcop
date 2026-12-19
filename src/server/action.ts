import { ZodError } from "zod";
import { isClinicSlug } from "../core/domain/clinic.ts";
import { DomainError } from "../core/use-cases/context.ts";

/**
 * What a mutation answers. Expected failures (validation, duplicate name,
 * record not found) come back as a message to show; anything else is thrown.
 */
export type ActionResult<T> = { ok: true; value: T } | { ok: false; message: string };

export async function runAction<T>(action: () => Promise<T>): Promise<ActionResult<T>> {
	try {
		return { ok: true, value: await action() };
	} catch (error) {
		if (error instanceof DomainError) return { ok: false, message: error.message };
		if (error instanceof ZodError) {
			return { ok: false, message: error.issues[0]?.message ?? "Dados inválidos." };
		}
		throw error;
	}
}

/**
 * What a screen sends to a clinic server function. `Input` types the call site
 * only: on the server nothing has checked it yet.
 */
export interface ClinicRequest<Input> {
	clinicSlug: string;
	input: Input;
}

/**
 * What a handler receives. `input` is `unknown` on purpose: it is whatever the
 * client sent, and only the use case's Zod schema turns it into typed data. A
 * handler that tries to use it without a use case does not compile.
 */
export interface ReceivedClinicRequest {
	clinicSlug: string;
	input: unknown;
}

/**
 * The clinic slug in what the client sent, or "" (which matches no clinic)
 * when it is missing or is not a slug. The format is defined by `isClinicSlug`.
 *
 * Example: `clinicSlugIn({ clinicSlug: "exemplo" })` → `"exemplo"`.
 */
export function clinicSlugIn(received: unknown): string {
	if (typeof received !== "object" || received === null) return "";
	const slug = (received as { clinicSlug?: unknown }).clinicSlug;
	return isClinicSlug(slug) ? slug : "";
}

function inputIn(received: unknown): unknown {
	if (typeof received !== "object" || received === null) return undefined;
	return (received as { input?: unknown }).input;
}

/**
 * Validator of a clinic server function that takes input. The call site is
 * typed with `Input`; the handler gets `ReceivedClinicRequest`.
 *
 * Example: `.validator(clinicRequest<CreatePayerInput>())`.
 */
export function clinicRequest<Input>() {
	return (received: ClinicRequest<Input>): ReceivedClinicRequest => ({
		clinicSlug: clinicSlugIn(received),
		input: inputIn(received),
	});
}

/** Validator of a clinic server function that takes nothing but the clinic. */
export function clinicOnly(received: { clinicSlug: string }): { clinicSlug: string } {
	return { clinicSlug: clinicSlugIn(received) };
}
