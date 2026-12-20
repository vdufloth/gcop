import { describe, expect, it } from "vitest";
import type { z } from "zod";
import { createEntryInput } from "./entry-inputs.ts";
import { createNamedItemInput } from "./named-items.ts";
import {
	listFilter,
	notesText,
	optionalId,
	optionalText,
	recordName,
} from "./shared.ts";

const firstMessage = (schema: z.ZodType, value: unknown): string =>
	schema.safeParse(value).error?.issues[0]?.message ?? "";

describe("validation messages", () => {
	it("are the schema's own, in Portuguese", () => {
		expect(firstMessage(recordName, "  ")).toBe("Informe o nome.");
		expect(firstMessage(recordName, 7)).toBe("Informe o nome.");
		expect(firstMessage(optionalId, 7)).toBe("Registro inválido.");
		expect(firstMessage(listFilter, { activeOnly: "sim" })).toBe("Filtro inválido.");
	});

	it("fall back to the Portuguese locale where a schema has none", () => {
		// An object schema has no message of its own for "not an object".
		const message = firstMessage(createNamedItemInput, "texto");
		expect(message).toMatch(/inválid/i);
		expect(message).not.toMatch(/invalid input/i);
	});
});

describe("optional texts", () => {
	it("turn empty into null and name the field past the limit", () => {
		expect(optionalText("A descrição deve").parse("  ")).toBeNull();
		expect(firstMessage(notesText, "a".repeat(2001))).toBe(
			"As observações devem ter no máximo 2000 caracteres.",
		);
		expect(notesText.parse("a".repeat(2000))).toHaveLength(2000);
	});

	it("tell a contract's description from its notes", () => {
		const result = createEntryInput.safeParse({
			kind: "contract",
			description: "a".repeat(2001),
			notes: "b".repeat(2001),
		});
		const messages = result.error?.issues.map((issue) => issue.message) ?? [];
		expect(messages).toContain("A descrição deve ter no máximo 2000 caracteres.");
		expect(messages).toContain("As observações devem ter no máximo 2000 caracteres.");
	});
});
