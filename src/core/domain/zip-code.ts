/**
 * A CEP as it is stored: its 8 digits. Any punctuation is accepted; null when
 * the count is wrong.
 *
 * Example: `normalizeZipCode("01310-100")` → `"01310100"`.
 */
export function normalizeZipCode(input: string): string | null {
	const digits = input.replace(/\D/g, "");
	return digits.length === 8 ? digits : null;
}

/** "01310100" → "01310-100". Unknown shapes are returned unchanged. */
export function formatZipCode(digits: string): string {
	return digits.replace(/^(\d{5})(\d{3})$/, "$1-$2");
}
