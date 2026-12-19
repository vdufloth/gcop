import { notFound, redirect } from "@tanstack/react-router";
import { getRequest } from "@tanstack/react-start/server";
import {
	type ClinicContext,
	DomainError,
	resolveClinicContext,
} from "../core/use-cases/context.ts";
import { getAuth } from "../infra/auth/auth-server.ts";
import { getDb } from "../infra/db/client.ts";
import { createRepositories } from "../infra/db/repositories/index.ts";

/** Server-only helpers shared by every server function and API route. */

export function repositories() {
	return createRepositories(getDb());
}

export async function currentUser() {
	const session = await getAuth().api.getSession({
		headers: getRequest().headers,
	});
	return session?.user ?? null;
}

/**
 * Signed-in user + membership check for the clinic in the URL. Every server
 * function that touches clinic data must start here.
 */
export async function requireClinicContext(clinicSlug: string): Promise<ClinicContext> {
	const user = await currentUser();
	if (!user) throw redirect({ to: "/login" });
	try {
		return await resolveClinicContext(repositories(), {
			clinicSlug,
			userId: user.id,
		});
	} catch (error) {
		if (error instanceof DomainError && error.code === "not_found") {
			throw notFound();
		}
		throw error;
	}
}
