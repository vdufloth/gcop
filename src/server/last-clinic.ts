import { getCookie, setCookie } from "@tanstack/react-start/server";

/**
 * The "last clinic" the browser signed in to: only its slug, so the next
 * login can show that clinic's name, logo and theme before anyone signs in
 * (`loginBranding`). Set on signing in; kept on signing out (the point is the
 * next login). httpOnly: no script reads it; SameSite=Lax; Secure when the
 * app's address is https (`secureCookies`).
 */
const LAST_CLINIC_COOKIE = "gcop-last-clinic";
const FOUR_HUNDRED_DAYS_SECONDS = 400 * 24 * 60 * 60;

/** The slug the request's cookie carries, unchecked (the use case checks it). */
export function readLastClinic(): string | undefined {
	return getCookie(LAST_CLINIC_COOKIE);
}

/** Remembers `clinicSlug` in the answer being built. */
export function rememberLastClinic(clinicSlug: string): void {
	setCookie(LAST_CLINIC_COOKIE, clinicSlug, {
		httpOnly: true,
		sameSite: "lax",
		secure: secureCookies(process.env.BETTER_AUTH_URL, process.env.NODE_ENV),
		path: "/",
		// The longest a browser keeps a cookie (Chromium caps at 400 days).
		maxAge: FOUR_HUNDRED_DAYS_SECONDS,
	});
}

/**
 * Whether the app's cookies carry `Secure`, decided as the auth library
 * decides for the session cookie: by the protocol of the app's address
 * (`BETTER_AUTH_URL`), or, without one, by running in production.
 *
 * Example: `secureCookies("https://gcop.example", "development")` → `true`.
 */
export function secureCookies(
	appUrl: string | undefined,
	nodeEnv: string | undefined,
): boolean {
	if (appUrl) return appUrl.startsWith("https://");
	return nodeEnv === "production";
}
