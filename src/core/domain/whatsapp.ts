/** Brazil's country calling code, assumed for numbers stored without one. */
const BRAZIL = "55";

/** A Brazilian mobile number without country code: DDD, a 9, eight digits. */
const BRAZILIAN_MOBILE = /^[1-9]\d9\d{8}$/;

/**
 * The number with its country code when it can be a mobile, else null. Stored
 * numbers have 10 to 13 digits: 11 are a Brazilian mobile (9 after the DDD),
 * 10 a Brazilian landline (no WhatsApp chat to offer), 12 or 13 already carry
 * a country code — a Brazilian one must then have the mobile shape too.
 */
function mobileWithCountry(digits: string): string | null {
	if (digits.length === 11) {
		return BRAZILIAN_MOBILE.test(digits) ? `${BRAZIL}${digits}` : null;
	}
	if (digits.length !== 12 && digits.length !== 13) return null;
	if (!digits.startsWith(BRAZIL)) return digits;
	return BRAZILIAN_MOBILE.test(digits.slice(2)) ? digits : null;
}

/**
 * The address that opens a WhatsApp chat with a stored phone number (digits
 * only, see `normalizePhone`), or null when the number cannot be a mobile
 * (a 10-digit landline, for one). A Brazilian number without the country code
 * gets it. The link never carries a prefilled text: nothing about a patient
 * goes into an address.
 *
 * Example: `whatsAppUrl("11987654321")` → `"https://wa.me/5511987654321"`;
 * `whatsAppUrl("1132654321")` → `null`.
 */
export function whatsAppUrl(phoneDigits: string | null): string | null {
	if (phoneDigits === null) return null;
	const withCountry = mobileWithCountry(phoneDigits.replace(/\D/g, ""));
	return withCountry === null ? null : `https://wa.me/${withCountry}`;
}
