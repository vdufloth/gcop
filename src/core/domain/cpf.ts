/** The check digit of the digits before it (weights grow from 2, right to left). */
function checkDigit(digits: string): number {
	const sum = Array.from(digits).reduce(
		(total, digit, index) => total + Number(digit) * (digits.length + 1 - index),
		0,
	);
	const rest = (sum * 10) % 11;
	return rest === 10 ? 0 : rest;
}

/**
 * A CPF as it is stored: its 11 digits. Any punctuation is accepted; null when
 * the count or the check digits are wrong, or all digits are the same.
 *
 * Example: `normalizeCpf("529.982.247-25")` → `"52998224725"`.
 */
export function normalizeCpf(input: string): string | null {
	const digits = input.replace(/\D/g, "");
	if (digits.length !== 11 || /^(\d)\1+$/.test(digits)) return null;
	const first = checkDigit(digits.slice(0, 9));
	const second = checkDigit(digits.slice(0, 10));
	return digits.endsWith(`${first}${second}`) ? digits : null;
}

/** "52998224725" → "529.982.247-25". Unknown shapes are returned unchanged. */
export function formatCpf(digits: string): string {
	return digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
}
