/**
 * Starts the server under test: a fresh temporary database, the invented data
 * and the production build, with the clock pinned. Playwright runs this as its
 * `webServer` and stops it when the run ends.
 *
 *   node e2e/server/launch.ts
 *
 * The environment of this process is NOT handed down. `mise` puts the real
 * DATABASE_URL (from `.env`) in it, so each child gets an explicit environment
 * built here, with the suite's own database, and `preload.ts` checks it again
 * inside the child before any app code runs.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { resolve } from "node:path";
import {
	assertSuiteDatabase,
	READY_LINE,
	REPOSITORY_ROOT,
	SUITE_NOW,
	suiteBaseUrl,
	suiteChildEnvironment,
	suiteDatabasePath,
	suiteDirectory,
	suitePort,
} from "../support/suite-env.ts";

const SERVER_ENTRY = resolve(REPOSITORY_ROOT, ".output/server/index.mjs");
const PRELOAD = resolve(REPOSITORY_ROOT, "e2e/server/preload.ts");
const SEED = resolve(REPOSITORY_ROOT, "e2e/server/seed.ts");
const ONE_HOUR_MS = 3_600_000;
const PROBE_TIMEOUT_MS = 1_000;
const PROBE_PAUSE_MS = 200;
const PROBE_ATTEMPTS = 100;

function fail(message: string): never {
	console.error(message);
	process.exit(1);
}

/**
 * Whether nobody listens on the suite's port. Checked before anything is
 * erased: a second run on the same port would otherwise wipe the database and
 * the sessions of a run in progress, and then announce the other run's server
 * as its own.
 */
function portIsFree(): Promise<boolean> {
	return new Promise((free) => {
		const probe = createServer();
		probe.once("error", () => free(false));
		probe.listen(suitePort(), "127.0.0.1", () => probe.close(() => free(true)));
	});
}

function prepareDirectory(): void {
	assertSuiteDatabase(suiteDatabasePath(), suiteDirectory());
	rmSync(suiteDirectory(), { recursive: true, force: true });
	mkdirSync(suiteDirectory(), { recursive: true });
}

/** The seed runs an hour "earlier", so nothing it writes is newer than the server's clock. */
function seedDatabase(): void {
	const earlier = new Date(new Date(SUITE_NOW).getTime() - ONE_HOUR_MS).toISOString();
	const seeded = spawnSync(
		process.execPath,
		["--import", PRELOAD, SEED, "--database", suiteDatabasePath(), "--workshops"],
		{
			cwd: REPOSITORY_ROOT,
			env: suiteChildEnvironment(process.env, earlier),
			stdio: "inherit",
		},
	);
	if (seeded.status !== 0) fail(`The seed failed (exit ${seeded.status}).`);
}

function startServer(): void {
	const server = spawn(process.execPath, ["--import", PRELOAD, SERVER_ENTRY], {
		cwd: REPOSITORY_ROOT,
		env: suiteChildEnvironment(process.env, SUITE_NOW),
		stdio: "inherit",
	});
	for (const signal of ["SIGINT", "SIGTERM"] as const) {
		process.on(signal, () => server.kill(signal));
	}
	server.on("exit", (code) => process.exit(code ?? 1));
}

async function answersHealthCheck(): Promise<boolean> {
	try {
		const answer = await fetch(`${suiteBaseUrl()}/api/health`, {
			signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
		});
		return answer.ok;
	} catch {
		return false;
	}
}

/**
 * Prints READY_LINE once the server answers. Playwright waits for this line
 * instead of probing the port itself: its probe has no timeout of its own, and
 * on some machines a connection to a port nobody listens on yet hangs.
 */
async function announceWhenReady(): Promise<void> {
	for (let attempt = 0; attempt < PROBE_ATTEMPTS; attempt += 1) {
		if (await answersHealthCheck()) {
			console.log(`${READY_LINE} at ${suiteBaseUrl()}`);
			return;
		}
		await new Promise((resolve) => setTimeout(resolve, PROBE_PAUSE_MS));
	}
	fail(`The server under test did not answer ${suiteBaseUrl()}/api/health.`);
}

if (!existsSync(SERVER_ENTRY)) {
	fail(`No production build at ${SERVER_ENTRY}; run "pnpm build" (or "mise run e2e").`);
}
if (!(await portIsFree())) {
	fail(
		`Porta ${suitePort()} em uso: outra execução da suíte (ou outro programa) está nela. Defina E2E_PORT com outra porta.`,
	);
}
try {
	prepareDirectory();
} catch (error) {
	fail(error instanceof Error ? error.message : String(error));
}
seedDatabase();
startServer();
await announceWhenReady();
