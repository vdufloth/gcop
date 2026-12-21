import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { SUITE_PASSWORD } from "./accounts.ts";

/*
 * Where the browser suite runs: its port, its temporary directory and its
 * database. Nothing here reads DATABASE_URL: in this repository `mise` loads
 * `.env` and puts the real database there, so the suite derives its own path
 * and hands it explicitly to the processes it starts.
 */

/** The instant the server and the browser clocks start at: noon of 15/03/2027 in São Paulo. */
export const SUITE_NOW = "2027-03-15T15:00:00.000Z";

/** What e2e/server/launch.ts prints when the server under test answers. */
export const READY_LINE = "Server under test ready";

/** Invented; signs the sessions of the temporary database only. */
const SUITE_SECRET = "browser-suite-secret-browser-suite-0000";

const DEFAULT_PORT = 43117;
const SUITE_DIR_PREFIX = "gcop-e2e-";

export const REPOSITORY_ROOT = resolve(
	dirname(fileURLToPath(import.meta.url)),
	"../..",
);

/** The port of the server under test; `E2E_PORT` overrides the default. */
export function suitePort(env: NodeJS.ProcessEnv = process.env): number {
	const port = Number(env.E2E_PORT ?? DEFAULT_PORT);
	if (Number.isInteger(port) && port >= 1024 && port <= 65535) return port;
	throw new Error(
		`Invalid E2E_PORT "${env.E2E_PORT}"; expected an integer from 1024 to 65535.`,
	);
}

export function suiteBaseUrl(port: number = suitePort()): string {
	return `http://127.0.0.1:${port}`;
}

/** One directory per port, so two runs on different ports do not share a database. */
export function suiteDirectory(port: number = suitePort()): string {
	return join(tmpdir(), `${SUITE_DIR_PREFIX}${port}`);
}

export function suiteDatabasePath(port: number = suitePort()): string {
	return join(suiteDirectory(port), "gcop.db");
}

function isInside(parent: string, child: string): boolean {
	const path = relative(resolve(parent), resolve(child));
	return path !== "" && !path.startsWith("..") && !isAbsolute(path);
}

/**
 * Refuses a directory that is not a suite directory: it must be named
 * `gcop-e2e-<port>`, sit directly in the system's temporary directory and be
 * outside the repository (where `data/` holds real data).
 *
 * Example: `assertSuiteDirectory(suiteDirectory())`.
 */
export function assertSuiteDirectory(directory: string): void {
	const path = resolve(directory);
	const named = basename(path).startsWith(SUITE_DIR_PREFIX);
	const temporary = resolve(dirname(path)) === resolve(tmpdir());
	const outsideRepository =
		!isInside(REPOSITORY_ROOT, path) && path !== REPOSITORY_ROOT;
	if (named && temporary && outsideRepository) return;
	throw new Error(
		`Refusing to run the browser suite in "${path}"; expected a directory named ${SUITE_DIR_PREFIX}<port> directly inside ${tmpdir()} and outside the repository.`,
	);
}

/**
 * Refuses a database that is not inside the suite's own temporary directory.
 * Every process of the suite that opens a database calls this first.
 *
 * Example: `assertSuiteDatabase(process.env.DATABASE_URL, process.env.GCOP_E2E_DIR)`.
 */
export function assertSuiteDatabase(
	databasePath: string | undefined,
	directory: string | undefined,
): void {
	if (!databasePath || !directory) {
		throw new Error(
			`Refusing to open a database for the browser suite: got database "${databasePath}" and directory "${directory}"; expected both to be set by e2e/server/launch.ts.`,
		);
	}
	assertSuiteDirectory(directory);
	if (isInside(directory, databasePath)) return;
	throw new Error(
		`Refusing to open "${resolve(databasePath)}" for the browser suite; expected a file inside ${resolve(directory)}.`,
	);
}

/**
 * The whole environment of a process the suite starts (the seed, the server).
 * Nothing is inherited from `inherited` but what the child needs to find Node
 * and the temporary directory: in particular not DATABASE_URL, which `mise`
 * fills with the real database.
 *
 * Example: `spawn(node, args, { env: suiteChildEnvironment(process.env, SUITE_NOW) })`.
 */
export function suiteChildEnvironment(
	inherited: NodeJS.ProcessEnv,
	now: string,
): NodeJS.ProcessEnv {
	const port = suitePort(inherited);
	return {
		PATH: inherited.PATH,
		HOME: inherited.HOME,
		TMPDIR: inherited.TMPDIR,
		NODE_ENV: "production",
		// Loopback only: the suite is the server's single client.
		HOST: "127.0.0.1",
		PORT: String(port),
		DATABASE_URL: suiteDatabasePath(port),
		BETTER_AUTH_URL: suiteBaseUrl(port),
		BETTER_AUTH_SECRET: SUITE_SECRET,
		// Production requires it; each test sends its own X-Forwarded-For
		// (fixtures.ts), and the suite is the server's only client.
		GCOP_CLIENT_IP_HEADER: "x-forwarded-for",
		GCOP_PASSWORD: SUITE_PASSWORD,
		GCOP_E2E_DIR: suiteDirectory(port),
		GCOP_E2E_NOW: now,
	};
}
