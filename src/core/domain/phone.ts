/**
 * Phone numbers are stored as digits only, the way WhatsApp links need them.
 * Brazilian numbers: area code + 8 or 9 digits, optionally preceded by 55.
 */
export function normalizePhone(input: string): string | null {
	const digits = input.replace(/\D/g, "");
	return digits.length >= 10 && digits.length <= 13 ? digits : null;
}

/** "11987654321" → "(11) 98765-4321". Unknown shapes are returned unchanged. */
export function formatPhone(digits: string): string {
	const local =
		digits.length > 11 && digits.startsWith("55") ? digits.slice(2) : digits;
	const match = /^(\d{2})(\d{4,5})(\d{4})$/.exec(local);
	if (!match) return digits;
	return `(${match[1]}) ${match[2]}-${match[3]}`;
}
