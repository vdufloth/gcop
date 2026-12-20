/** UUID v7: time-ordered, so it indexes well in both SQLite and PostgreSQL. */
export function newId(now: number = Date.now()): string {
	const bytes = new Uint8Array(16);
	crypto.getRandomValues(bytes);
	const time = BigInt(now);
	for (let index = 0; index < 6; index++) {
		bytes[index] = Number((time >> BigInt(8 * (5 - index))) & 0xffn);
	}
	bytes[6] = ((bytes[6] as number) & 0x0f) | 0x70;
	bytes[8] = ((bytes[8] as number) & 0x3f) | 0x80;
	const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** How many random bytes a secret token has (256 bits). */
const SECRET_TOKEN_BYTES = 32;

/** A secret token as `newSecretToken` makes it: 64 lowercase hex digits. */
const SECRET_TOKEN = /^[0-9a-f]{64}$/;

/**
 * A token nobody can guess: 256 bits from the platform's secure random
 * source, as hex, with nothing of the time or of any content in it. For
 * addresses that work without a session (the clinic logo's).
 *
 * Example: `newSecretToken()` → `"9f86d081884c7d65…"` (64 hex digits).
 */
export function newSecretToken(): string {
	const bytes = new Uint8Array(SECRET_TOKEN_BYTES);
	crypto.getRandomValues(bytes);
	return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Whether a value has the shape of a secret token, checked before any lookup.
 *
 * Example: `isSecretToken("abc")` → `false`.
 */
export function isSecretToken(value: unknown): value is string {
	return typeof value === "string" && SECRET_TOKEN.test(value);
}
