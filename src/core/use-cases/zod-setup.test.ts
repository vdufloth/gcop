import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import "./zod-setup.ts";

const SRC = join(import.meta.dirname, "..", "..");

/** Every source file of `src` (tests left out), as paths relative to `src`. */
function sourceFiles(dir: string = SRC): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) return sourceFiles(path);
		if (!/\.tsx?$/.test(entry.name) || /\.test\.tsx?$/.test(entry.name)) return [];
		return [relative(SRC, path)];
	});
}

/** Builds schemas: imports zod's `z` (a module that only imports `ZodError` does not). */
const BUILDS_SCHEMAS =
	/import\s*\{[^}]*\bz\b[^}]*\}\s*from\s*"zod"|import \* as z from "zod"/;

/** Imports the setup, directly or through `shared.ts` (which imports it first). */
const SETS_UP_ZOD = /(from |import )"\.\/(shared|zod-setup)\.ts"/;

describe("zod-setup", () => {
	it("is imported (or `shared.ts`) by every module that builds a schema", () => {
		const missing = sourceFiles().filter((file) => {
			if (file.endsWith("zod-setup.ts")) return false;
			const text = readFileSync(join(SRC, file), "utf8");
			return BUILDS_SCHEMAS.test(text) && !SETS_UP_ZOD.test(text);
		});
		expect(missing).toEqual([]);
	});

	it("turns off zod's eval probe and keeps messages in Portuguese", () => {
		expect(z.config().jitless).toBe(true);
		const result = z.object({ nome: z.string() }).safeParse({});
		expect(result.success).toBe(false);
		expect(result.error?.issues[0]?.message).toMatch(/esperado|Entrada inválida/i);
	});
});
