import type { Repositories } from "../core/ports/index.ts";
import { getClinicLogo } from "../core/use-cases/clinic-logo.ts";
import { DomainError, resolveClinicContext } from "../core/use-cases/context.ts";

/** What the logo route needs from the outside: who is asking, and the data. */
export interface LogoRequest {
	/** The signed-in user's id, or null when nobody is signed in. */
	userId: string | null;
	clinicSlug: string;
	/** The `v` of the address: the version the page was told about. */
	version: string | null;
}

/** Nothing but the image may come out of this address, and it runs nothing. */
const LOCKED_DOWN = {
	"X-Content-Type-Options": "nosniff",
	"Content-Security-Policy": "default-src 'none'; sandbox",
	"Cross-Origin-Resource-Policy": "same-origin",
};

const A_YEAR_SECONDS = 365 * 24 * 60 * 60;

/**
 * One answer for "not signed in", "no such clinic", "not a member" and "no
 * logo": none of them tells a stranger whether the clinic exists.
 */
function logoNotFound(): Response {
	return new Response(null, {
		status: 404,
		headers: { ...LOCKED_DOWN, "Cache-Control": "private, no-store" },
	});
}

/**
 * The clinic's logo as an HTTP answer, for a signed-in member of that clinic;
 * anyone else gets the same 404 as a clinic without a logo. The content type
 * is the one detected at upload. A request that names the current version
 * (`?v=`) may be kept by the browser for a year (a new upload has a new
 * version, so a new address); any other is revalidated every time. The cache
 * is always private: the image belongs to the clinic's members.
 *
 * Example: `clinicLogoResponse(repositories(), { userId, clinicSlug: "exemplo",
 * version: "0193…" })`.
 */
export async function clinicLogoResponse(
	repos: Pick<Repositories, "clinics" | "clinicLogos">,
	request: LogoRequest,
): Promise<Response> {
	if (request.userId === null) return logoNotFound();
	const { clinicSlug, userId } = request;
	try {
		const context = await resolveClinicContext(repos, { clinicSlug, userId });
		const logo = await getClinicLogo(repos, context);
		if (!logo) return logoNotFound();
		const current = request.version === logo.version;
		return new Response(logo.bytes as Uint8Array<ArrayBuffer>, {
			headers: {
				...LOCKED_DOWN,
				"Content-Type": logo.contentType,
				"Content-Length": String(logo.bytes.length),
				"Content-Disposition": "inline",
				"Cache-Control": current
					? `private, max-age=${A_YEAR_SECONDS}, immutable`
					: "private, no-cache",
			},
		});
	} catch (error) {
		if (error instanceof DomainError && error.code === "not_found")
			return logoNotFound();
		throw error;
	}
}
