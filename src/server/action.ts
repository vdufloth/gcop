import { ZodError } from "zod";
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
 * Shape of what the client sends to a clinic server function. The fields of
 * `input` are validated by the use case (Zod), not here.
 */
export interface ClinicRequest<Input> {
	clinicSlug: string;
	input: Input;
}

export function clinicRequest<Input>() {
	return (data: ClinicRequest<Input>): ClinicRequest<Input> => ({
		clinicSlug: String(data?.clinicSlug ?? ""),
		input: data?.input,
	});
}

/** For server functions that take nothing but the clinic. */
export function clinicOnly(data: { clinicSlug: string }): { clinicSlug: string } {
	return { clinicSlug: String(data?.clinicSlug ?? "") };
}
