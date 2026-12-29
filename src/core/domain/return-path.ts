import { isClinicSlug } from "./clinic.ts";

/*
 * Where the login page sends someone back to: the page they asked for before
 * being asked to sign in. The address travels in `/login?redirect=…`, so
 * anyone can write a link with any value there; only a path of the app itself,
 * in a clinic the user belongs to, is ever followed. Anything else lands on
 * `/`, which opens the user's clinic.
 */

/** The longest return address kept; a longer one is not one of the app's. */
const MAX_RETURN_LENGTH = 512;

/**
 * Path segments: a clinic slug, screen names and record ids. Nothing else
 * (no dot, percent sign, colon, at sign or backslash) can come through, so
 * `..`, encoded tricks and other hosts are out by construction.
 */
const APP_PATH = /^(\/[A-Za-z0-9_-]+)+\/?$/;

/**
 * Query parameters the screens use, all ids, months, years and option codes.
 * None of them carries a name (names never go into addresses; a search by
 * name is a POST), and a parameter not on this list is dropped: a future one
 * comes back only once it is added here.
 */
const SAFE_QUERY_KEYS: readonly string[] = [
	"month",
	"year",
	"status",
	"source",
	"tab",
	"show",
	"partner",
	"names",
	"patient",
	"new",
	"category",
	"basis",
	"view",
	"dia",
	"method",
	"inactive",
];

/** An id, a month ("2027-03"), a year, a code ("initials", "true"). */
const SAFE_QUERY_VALUE = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * The return address in a canonical form, before knowing the user: a path of
 * a clinic screen with only the known-safe query parameters, or null when
 * `raw` is not such a path (another site, `//host`, a scheme, `..`, a reserved
 * first segment, too long).
 *
 * Example: `returnPathShape("/exemplo/atendimentos?month=2027-03&q=x#top")` →
 * `"/exemplo/atendimentos?month=2027-03"`; `returnPathShape("//evil.com")` → `null`.
 */
export function returnPathShape(raw: unknown): string | null {
	if (typeof raw !== "string" || raw.length > MAX_RETURN_LENGTH) return null;
	const withoutHash = raw.split("#", 1)[0] ?? "";
	const queryStart = withoutHash.indexOf("?");
	const path = queryStart === -1 ? withoutHash : withoutHash.slice(0, queryStart);
	if (!APP_PATH.test(path)) return null;
	const clinic = path.split("/")[1];
	if (!isClinicSlug(clinic)) return null;
	if (queryStart === -1) return path;
	const kept = new URLSearchParams();
	for (const [key, value] of new URLSearchParams(withoutHash.slice(queryStart + 1))) {
		if (!SAFE_QUERY_KEYS.includes(key) || kept.has(key)) continue;
		if (SAFE_QUERY_VALUE.test(value)) kept.set(key, value);
	}
	const query = kept.toString();
	return query === "" ? path : `${path}?${query}`;
}

/**
 * The clinic a return address points at (its first segment), or null when
 * `raw` is not a clinic screen's address. Says nothing about whether the
 * clinic exists or who may open it.
 *
 * Example: `clinicOfReturnPath("/exemplo/resumo")` → `"exemplo"`;
 * `clinicOfReturnPath("/")` → `null`; `clinicOfReturnPath("//evil.com")` → `null`.
 */
export function clinicOfReturnPath(raw: unknown): string | null {
	const shape = returnPathShape(raw);
	return shape === null ? null : (shape.split("/")[1] ?? null);
}

/**
 * Where to go after signing in: the address asked for when it is a clinic
 * screen of one of `memberOf` (the user's clinic slugs), or `/` otherwise.
 *
 * Example: `returnPath("/exemplo/resumo", ["exemplo"])` → `"/exemplo/resumo"`;
 * `returnPath("/outra/resumo", ["exemplo"])` → `"/"`;
 * `returnPath("https://evil.com", ["exemplo"])` → `"/"`.
 */
export function returnPath(raw: unknown, memberOf: readonly string[]): string {
	const shape = returnPathShape(raw);
	if (shape === null) return "/";
	const clinic = shape.split("/")[1] ?? "";
	return memberOf.includes(clinic) ? shape : "/";
}

/**
 * The login page's address for someone who was on `current` (path and query
 * of the page) when the session ended: it carries the way back when there is
 * one worth keeping. `ended`: the page was in use, so the login says that the
 * session ended; an address opened without a session has nothing to explain.
 *
 * Example: `loginPath("/exemplo/resumo?year=2027")` →
 * `"/login?redirect=%2Fexemplo%2Fresumo%3Fyear%3D2027"`; `loginPath("/")` → `"/login"`;
 * `loginPath("/", { ended: true })` → `"/login?ended=true"`.
 */
export function loginPath(current: string, { ended = false } = {}): string {
	const shape = returnPathShape(current);
	const search = new URLSearchParams();
	if (shape !== null) search.set("redirect", shape);
	if (ended) search.set("ended", "true");
	return search.size === 0 ? "/login" : `/login?${search}`;
}
