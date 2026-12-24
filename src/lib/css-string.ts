/**
 * A text as a CSS string literal, for `content:` in a style sheet built here.
 *
 * Example: `cssString("A;B")` → `"A\3b B"`, quotes included.
 */
export function cssString(text: string): string {
	const escaped = text.replace(
		/[^\p{L}\p{N} .,–\-()]/gu,
		(char) => `\\${(char.codePointAt(0) ?? 0).toString(16)} `,
	);
	return `"${escaped}"`;
}
