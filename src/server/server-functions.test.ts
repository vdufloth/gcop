import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Guard for the tenant check: every server function in `src/server` must go
 * through the `withClinic` middleware, which is the only way to a
 * `ClinicContext`. The few that work outside a clinic are listed by name.
 */
const OUTSIDE_A_CLINIC = ["resolveHome"];

const serverDir = import.meta.dirname;

interface ServerFunctionSource {
	file: string;
	name: string;
	source: string;
}

function serverFunctionSources(): ServerFunctionSource[] {
	const files = readdirSync(serverDir).filter(
		(file) => file.endsWith(".ts") && !file.endsWith(".test.ts"),
	);
	return files.flatMap((file) => {
		const text = readFileSync(join(serverDir, file), "utf8");
		const declarations = text.split(/^export const /m).slice(1);
		return declarations
			.filter((source) => source.includes("createServerFn("))
			.map((source) => ({ file, name: source.split(/\W/)[0] ?? "", source }));
	});
}

describe("server functions", () => {
	const found = serverFunctionSources();

	it("are all seen by this guard", () => {
		const code = readdirSync(serverDir)
			.filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"))
			.flatMap((file) => readFileSync(join(serverDir, file), "utf8").split("\n"))
			.filter((line) => !/^\s*(\*|\/\/|\/\*)/.test(line));
		const calls = code.filter((line) => line.includes("createServerFn("));
		expect(found.length).toBeGreaterThan(20);
		// One `export const` per call: none hidden in a helper or a local.
		expect(found).toHaveLength(calls.length);
	});

	it("resolve the clinic context through the middleware", () => {
		const unguarded = found
			.filter((fn) => !OUTSIDE_A_CLINIC.includes(fn.name))
			.filter(
				(fn) =>
					!/createServerFn\([^)]*\)\s*\.middleware\(\[withClinic\]\)/.test(fn.source),
			)
			.map((fn) => `${fn.file}: ${fn.name}`);
		expect(unguarded).toEqual([]);
	});

	it("take the clinic from the validated request, never from elsewhere", () => {
		const withoutValidator = found
			.filter((fn) => !OUTSIDE_A_CLINIC.includes(fn.name))
			.filter(
				(fn) => !/\.validator\((clinicOnly|clinicRequest<[^)]*>\(\))\)/.test(fn.source),
			)
			.map((fn) => `${fn.file}: ${fn.name}`);
		expect(withoutValidator).toEqual([]);
	});

	it("that work outside a clinic are exactly the listed ones", () => {
		const outside = found
			.filter((fn) => !fn.source.includes("withClinic"))
			.map((fn) => fn.name);
		expect(outside).toEqual(OUTSIDE_A_CLINIC);
	});
});
