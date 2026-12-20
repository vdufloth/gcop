/**
 * The id of the record an imported row becomes: always the same for the same
 * clinic, sheet and row, so importing a workbook twice writes each row once
 * (creates are idempotent on the id). It has the shape of a UUID and says
 * nothing about the row.
 *
 * Example: `await importedRecordId(clinicId, "Atendimentos", 37)` → `"3f2a…"`.
 */
export async function importedRecordId(
	clinicId: string,
	sheet: string,
	row: number,
): Promise<string> {
	const source = new TextEncoder().encode(`gcop-import|${clinicId}|${sheet}|${row}`);
	const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", source));
	// Version 8 ("custom") and the RFC variant, so it is a well-formed UUID.
	digest[6] = ((digest[6] as number) & 0x0f) | 0x80;
	digest[8] = ((digest[8] as number) & 0x3f) | 0x80;
	const hex = Array.from(digest.slice(0, 16), (byte) =>
		byte.toString(16).padStart(2, "0"),
	).join("");
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
