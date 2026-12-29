import { type ClinicTheme, DEFAULT_CLINIC_THEME } from "./clinic-theme.ts";

/** What a clinic starts with; the settings screen changes all but the time zone later. */
export const CLINIC_DEFAULTS: {
	taxRateBps: number;
	followUpAlertDays: number;
	timeZone: string;
	theme: ClinicTheme;
	transferDueDay: number;
} = {
	/** Tax on invoiced revenue: 6%. */
	taxRateBps: 600,
	followUpAlertDays: 15,
	timeZone: "America/Sao_Paulo",
	theme: DEFAULT_CLINIC_THEME,
	/** A partner's transfer falls due on this day of the month after it. */
	transferDueDay: 10,
};

export const CLINIC_SLUG_MAX_LENGTH = 80;

const CLINIC_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * Names a clinic cannot take: the app's own top-level routes (`src/routes`:
 * `api`, `login`) and the paths browsers and servers ask for at the root. A
 * clinic with one of them could never be opened.
 */
export const RESERVED_CLINIC_SLUGS: readonly string[] = [
	"api",
	"login",
	"logout",
	"assets",
	"static",
	"public",
	"favicon",
	"robots",
	"manifest",
	"sw",
	"well-known",
];

/**
 * Whether a value can be a clinic's URL segment: lowercase letters, digits and
 * single hyphens, at most 80 characters, and not a name the app's own routes
 * use (`RESERVED_CLINIC_SLUGS`). The only place that defines it.
 *
 * Example: `isClinicSlug("clinica-exemplo")` → `true`; `isClinicSlug("A b")` → `false`;
 * `isClinicSlug("api")` → `false`.
 */
export function isClinicSlug(value: unknown): value is string {
	return (
		typeof value === "string" &&
		value.length <= CLINIC_SLUG_MAX_LENGTH &&
		CLINIC_SLUG.test(value) &&
		!RESERVED_CLINIC_SLUGS.includes(value)
	);
}
