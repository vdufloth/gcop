import { notFound, redirect } from "@tanstack/react-router";
import { getRequest } from "@tanstack/react-start/server";
import {
	type ClinicContext,
	DomainError,
	resolveClinicContext,
} from "../core/use-cases/context.ts";
import { getAuth, getSessionAccount } from "../infra/auth/auth-server.ts";
import { getDb, withConnection } from "../infra/db/client.ts";
import { createRepositories } from "../infra/db/repositories/index.ts";
import { isFromAnotherAccount } from "../lib/page-account.ts";

/** Server-only helpers shared by every server function and API route. */

export function repositories() {
	return createRepositories(getDb());
}

/** The account of the session the request being served came with. */
export function sessionAccount() {
	return getSessionAccount(() => getRequest().headers);
}

export async function currentUser() {
	const headers = getRequest().headers;
	const session = await withConnection(getDb(), () =>
		getAuth().api.getSession({ headers }),
	);
	return session?.user ?? null;
}

/**
 * Signed-in user + membership check for the clinic in the URL. Called only by
 * the `withClinic` middleware (`clinic-middleware.ts`), never by a handler. A
 * page loaded by another account (this browser signed in to a second one, in
 * another tab) is answered as one whose session ended: nothing of it is saved
 * under the wrong name, nor shown to the wrong person.
 */
export async function requireClinicContext(clinicSlug: string): Promise<ClinicContext> {
	const user = await currentUser();
	if (!user || isFromAnotherAccount(getRequest().headers, user.id)) {
		throw redirect({ to: "/login" });
	}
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
