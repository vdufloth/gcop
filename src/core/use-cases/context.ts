import type { Clinic, Repositories, Role } from "../ports/repositories.ts";

/**
 * Who is acting and on which clinic. It is only ever built by
 * `resolveClinicContext`, after checking membership, so use cases can trust it.
 * The UI, the future REST API and the future MCP server all go through it.
 */
export interface ClinicContext {
	clinic: Clinic;
	userId: string;
	role: Role;
}

export class DomainError extends Error {
	readonly code: "not_found" | "forbidden" | "invalid";

	constructor(code: DomainError["code"], message: string) {
		super(message);
		this.name = "DomainError";
		this.code = code;
	}
}

export async function resolveClinicContext(
	repos: Pick<Repositories, "clinics">,
	input: { clinicSlug: string; userId: string },
): Promise<ClinicContext> {
	const clinic = await repos.clinics.findBySlug(input.clinicSlug);
	// Same answer for "no such clinic" and "not a member", so slugs do not leak.
	if (!clinic) throw new DomainError("not_found", "Clínica não encontrada.");
	const role = await repos.clinics.roleOf(clinic.id, input.userId);
	if (!role) throw new DomainError("not_found", "Clínica não encontrada.");
	return { clinic, userId: input.userId, role };
}
