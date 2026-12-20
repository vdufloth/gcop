import { describe, expect, it } from "vitest";
import { importedRecordId } from "./record-id.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("importedRecordId", () => {
	it("is a UUID that is the same every time for the same row", async () => {
		const id = await importedRecordId("clinica-1", "Atendimentos", 37);
		expect(id).toMatch(UUID);
		expect(await importedRecordId("clinica-1", "Atendimentos", 37)).toBe(id);
	});

	it("differs by clinic, sheet and row", async () => {
		const ids = await Promise.all([
			importedRecordId("clinica-1", "Atendimentos", 37),
			importedRecordId("clinica-2", "Atendimentos", 37),
			importedRecordId("clinica-1", "Recebimentos", 37),
			importedRecordId("clinica-1", "Atendimentos", 38),
		]);
		expect(new Set(ids).size).toBe(4);
	});
});
