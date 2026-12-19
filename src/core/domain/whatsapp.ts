/** Brazil's country calling code, assumed for numbers stored without one. */
const BRAZIL = "55";

/**
 * The address that opens a WhatsApp chat with a stored phone number (digits
 * only, see `normalizePhone`). Numbers of 10 or 11 digits are Brazilian without
 * the country code, so it is added; longer ones already carry theirs. The link
 * never carries a prefilled text: nothing about a patient goes into an address.
 *
 * Example: `whatsAppUrl("11987654321")` → `"https://wa.me/5511987654321"`.
 */
export function whatsAppUrl(phoneDigits: string | null): string | null {
	if (phoneDigits === null) return null;
	const digits = phoneDigits.replace(/\D/g, "");
	if (digits.length < 10 || digits.length > 13) return null;
	const withCountry = digits.length <= 11 ? `${BRAZIL}${digits}` : digits;
	return `https://wa.me/${withCountry}`;
}
