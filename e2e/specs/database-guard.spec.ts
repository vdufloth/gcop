import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { expect, test } from "../support/fixtures.ts";
import {
	assertSuiteDatabase,
	assertSuiteDirectory,
	REPOSITORY_ROOT,
	SUITE_NOW,
	suiteChildEnvironment,
	suiteDatabasePath,
	suiteDirectory,
	suitePort,
} from "../support/suite-env.ts";

/*
 * The suite must never open a database that is not its own. In this
 * repository `mise` exports the real DATABASE_URL (from `.env`) to every
 * command, so these tests prove that the suite neither uses that variable nor
 * accepts a path outside its temporary directory. No browser here.
 */

const PRELOAD = resolve(REPOSITORY_ROOT, "e2e/server/preload.ts");
const LAUNCH = resolve(REPOSITORY_ROOT, "e2e/server/launch.ts");
const SEED = resolve(REPOSITORY_ROOT, "e2e/server/seed.ts");
/** Stands for the real database: a path outside the suite's directory. Never created. */
const OUTSIDE = join(tmpdir(), "gcop-e2e-outside", "real.db");

const DEMO_PASSWORD = { GCOP_PASSWORD: "senha-de-demonstracao" };

function fingerprint(path: string): string {
	return createHash("sha256").update(readFileSync(path)).digest("hex");
}

interface Finished {
	status: number | null;
	output: string;
}

function runNode(args: string[], env: NodeJS.ProcessEnv): Finished {
	const child = spawnSync(process.execPath, args, {
		cwd: REPOSITORY_ROOT,
		env: { PATH: process.env.PATH, TMPDIR: process.env.TMPDIR, ...env },
		encoding: "utf8",
	});
	return { status: child.status, output: `${child.stdout}${child.stderr}` };
}

/** Starts a process the way the server under test starts, with nothing to run. */
function runPreload(databaseUrl: string | undefined, directory: string | undefined) {
	return runNode(["--import", PRELOAD, "--eval", "console.log('app code ran')"], {
		DATABASE_URL: databaseUrl,
		GCOP_E2E_DIR: directory,
		GCOP_E2E_NOW: SUITE_NOW,
	});
}

/** A folder for databases these tests create, inside the suite's own directory. */
function scratchDirectory(): string {
	const parent = join(suiteDirectory(), "guard");
	mkdirSync(parent, { recursive: true });
	return mkdtempSync(join(parent, "run-"));
}

test.describe("the environment handed to the server", () => {
	test("ignores an inherited DATABASE_URL and names the suite's own database", () => {
		const inherited = {
			PATH: "/bin",
			DATABASE_URL: OUTSIDE,
			BETTER_AUTH_SECRET: "real",
		};
		const env = suiteChildEnvironment(inherited, SUITE_NOW);
		expect(env.DATABASE_URL).toBe(suiteDatabasePath());
		expect(env.GCOP_E2E_DIR).toBe(suiteDirectory());
		expect(env.BETTER_AUTH_SECRET).not.toBe("real");
		expect(() => assertSuiteDatabase(env.DATABASE_URL, env.GCOP_E2E_DIR)).not.toThrow();
	});
});

test.describe("the preload of the server under test", () => {
	test("refuses a database outside the suite's directory, before any app code", () => {
		const run = runPreload(OUTSIDE, suiteDirectory());
		expect(run.status).toBe(1);
		expect(run.output).toContain(`Refusing to open "${OUTSIDE}"`);
		expect(run.output).not.toContain("app code ran");
		expect(existsSync(OUTSIDE)).toBe(false);
	});

	test("refuses a path that climbs out of the suite's directory", () => {
		const climbing = join(suiteDirectory(), "..", "gcop-e2e-outside", "real.db");
		expect(runPreload(climbing, suiteDirectory()).status).toBe(1);
	});

	test("refuses the repository's own data folder", () => {
		const repositoryData = resolve(REPOSITORY_ROOT, "data");
		const run = runPreload(join(repositoryData, "gcop.db"), repositoryData);
		expect(run.status).toBe(1);
		expect(run.output).toContain("Refusing to run the browser suite");
	});

	test("refuses to start without a database or a directory", () => {
		expect(runPreload(undefined, suiteDirectory()).status).toBe(1);
		expect(runPreload(suiteDatabasePath(), undefined).status).toBe(1);
	});

	test("accepts the suite's own database and pins the clock", () => {
		const run = runNode(
			["--import", PRELOAD, "--eval", "console.log(new Date().toISOString())"],
			suiteChildEnvironment(process.env, SUITE_NOW),
		);
		expect(run.status).toBe(0);
		expect(run.output.slice(0, 16)).toBe(SUITE_NOW.slice(0, 16));
	});
});

test.describe("the suite's directory", () => {
	test("must be gcop-e2e-<port>, directly in the temporary directory, outside the repository", () => {
		expect(() => assertSuiteDirectory(suiteDirectory())).not.toThrow();
		expect(() => assertSuiteDirectory(tmpdir())).toThrow(/Refusing/);
		expect(() => assertSuiteDirectory(join(tmpdir(), "other"))).toThrow(/Refusing/);
		expect(() => assertSuiteDirectory(join(tmpdir(), "deeper", "gcop-e2e-1"))).toThrow(
			/Refusing/,
		);
		expect(() => assertSuiteDirectory(join(REPOSITORY_ROOT, "gcop-e2e-1"))).toThrow(
			/Refusing/,
		);
	});
});

test.describe("the launcher", () => {
	test("refuses a port in use and erases nothing of the run that holds it", () => {
		// This very run holds the port: a second launcher must leave its files alone.
		const run = runNode([LAUNCH], {
			E2E_PORT: String(suitePort()),
			HOME: process.env.HOME,
		});
		expect(run.status).toBe(1);
		expect(run.output).toContain(`Porta ${suitePort()} em uso`);
		expect(existsSync(suiteDatabasePath())).toBe(true);
	});
});

test.describe("the seed command", () => {
	test("wants the database named: DATABASE_URL alone is refused and never opened", () => {
		const unnamed = join(scratchDirectory(), "from-environment.db");
		const run = runNode([SEED], {
			DATABASE_URL: unnamed,
			GCOP_PASSWORD: "x".repeat(12),
		});
		expect(run.status).toBe(1);
		expect(run.output).toContain("DATABASE_URL is ignored");
		expect(existsSync(unnamed)).toBe(false);
	});

	test("fills a database that does not exist and refuses the same file afterwards", () => {
		const database = join(scratchDirectory(), "demo.db");
		const first = runNode([SEED, "--database", database], DEMO_PASSWORD);
		expect(first.output).toContain(`Seeded ${database}`);
		expect(first.status).toBe(0);

		const second = runNode([SEED, "--database", database], DEMO_PASSWORD);
		expect(second.status).toBe(1);
		expect(second.output).toContain("already exists and is not empty");
	});

	test("leaves an existing database byte for byte as it was, even one behind on migrations", () => {
		// Stands for a real database of an older version: a table, no migrations.
		const database = join(scratchDirectory(), "older.db");
		const made = runNode(
			[
				"--eval",
				"const D=require('better-sqlite3');const d=new D(process.argv[1]);d.exec('create table kept (id integer)');d.exec('insert into kept values (1)');d.close()",
				database,
			],
			{},
		);
		expect(made.status, made.output).toBe(0);
		const before = fingerprint(database);

		const run = runNode([SEED, "--database", database], DEMO_PASSWORD);
		expect(run.status).toBe(1);
		expect(run.output).toContain("already exists and is not empty");
		expect(fingerprint(database)).toBe(before);
		expect(readdirSync(dirname(database))).toEqual(["older.db"]);
	});
});
