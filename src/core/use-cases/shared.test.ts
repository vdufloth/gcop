import { describe, expect, it } from "vitest";
import type { z } from "zod";
import { createNamedItemInput } from "./named-items.ts";
import { listFilter, optionalId, recordName } from "./shared.ts";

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
