/** What a clinic starts with; the settings screen changes the first two later. */
export const CLINIC_DEFAULTS = {
	/** Tax on invoiced revenue: 6%. */
	taxRateBps: 600,
	followUpAlertDays: 15,
	timeZone: "America/Sao_Paulo",
} as const;

export const CLINIC_SLUG_MAX_LENGTH = 80;

const CLINIC_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * Whether a value can be a clinic's URL segment: lowercase letters, digits and
 * single hyphens, at most 80 characters. The only place that defines it.
 *
 * Example: `isClinicSlug("clinica-exemplo")` → `true`; `isClinicSlug("A b")` → `false`.
 */
export function isClinicSlug(value: unknown): value is string {
	return (
		typeof value === "string" &&
		value.length <= CLINIC_SLUG_MAX_LENGTH &&
		CLINIC_SLUG.test(value)
	);
}
