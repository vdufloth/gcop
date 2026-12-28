import { isClinicSlug } from "../domain/clinic.ts";
import { type IsoDate, todayIn } from "../domain/dates.ts";
import type { Clinic, Repositories, Role } from "../ports/index.ts";

/**
 * Who is acting and on which clinic. It is only ever built by
 * `resolveClinicContext`, after checking membership, so use cases can trust it.
 * The UI, the future REST API and the future MCP server all go through it.
 */
export interface ClinicContext {
	clinic: Clinic;
	userId: string;
	role: Role;
	/**
	 * Today in the clinic's time zone, read from the clock once per request.
	 * Rules that depend on "today" use this instead of the clock, so they give
	 * the same answer through the whole request and tests can fix the date.
	 */
	today: IsoDate;
}

export class DomainError extends Error {
	/**
	 * "conflict": the record changed since the caller read it. "locked": it can
	 * no longer be changed at all.
	 */
	readonly code: "not_found" | "forbidden" | "invalid" | "conflict" | "locked";
	/**
	 * What of the input the message is about, when it is about one thing: its
	 * path, as Zod names it ("birthDate"). A form shows it at that field.
	 */
	readonly field?: string;

	constructor(code: DomainError["code"], message: string, field?: string) {
		super(message);
		this.name = "DomainError";
		this.code = code;
		this.field = field;
	}
}

/**
 * The session the request came with is gone (closed on another device, or
 * expired) and the person has to sign in again. Adapters turn it into their
 * own "sign in again": the web app sends the browser to the login page.
 */
export class SessionEndedError extends Error {
	constructor() {
		super("The session of this request has ended; expected a signed-in user.");
		this.name = "SessionEndedError";
	}
}

export async function resolveClinicContext(
	repos: Pick<Repositories, "clinics">,
	input: { clinicSlug: unknown; userId: string; now?: Date },
): Promise<ClinicContext> {
	// Same answer for "not a slug", "no such clinic" and "not a member", so
	// slugs do not leak.
	if (!isClinicSlug(input.clinicSlug)) {
		throw new DomainError("not_found", "Clínica não encontrada.");
	}
	const clinic = await repos.clinics.findBySlug(input.clinicSlug);
	if (!clinic) throw new DomainError("not_found", "Clínica não encontrada.");
	const role = await repos.clinics.roleOf(clinic.id, input.userId);
	if (!role) throw new DomainError("not_found", "Clínica não encontrada.");
	const today = todayIn(clinic.timeZone, input.now ?? new Date());
	return { clinic, userId: input.userId, role, today };
}
