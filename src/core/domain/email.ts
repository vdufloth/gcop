/**
 * Whether a text has the shape of an e-mail address (something@domain.tld, no
 * spaces). It catches typing mistakes; it does not prove the address exists.
 *
 * Example: `isEmailAddress("mae@example.com")` → `true`.
 */
export function isEmailAddress(text: string): boolean {
	return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(text);
}
