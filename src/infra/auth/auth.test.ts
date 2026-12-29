import { describe, expect, it } from "vitest";
import { createTestAccounts } from "../../test-support/test-accounts.ts";
import { createTestApp } from "../../test-support/test-app.ts";
import { createAccountRegistry } from "./accounts.ts";
import { assertAuthSecret, createAuth } from "./auth.ts";
import { SERVED_AUTH_PATHS } from "./served-routes.ts";

/** Invented, for tests only. */
const TEST_SECRET = "test-secret-test-secret-test-secret-0000";
const account = {
	email: "pessoa@example.test",
	name: "Pessoa Teste",
	password: "senha-inventada-1",
};

describe("assertAuthSecret", () => {
	it("returns a secret that is long enough", () => {
		expect(assertAuthSecret(TEST_SECRET)).toBe(TEST_SECRET);
	});

	it("refuses a missing or short secret without printing it", () => {
		expect(() => assertAuthSecret(undefined)).toThrow("at least 32 characters, got 0");
		expect(() => assertAuthSecret("")).toThrow("got 0");
		const short = "short-but-secret";
		expect(() => assertAuthSecret(short)).toThrow("got 16");
		expect(() => assertAuthSecret(short)).not.toThrow(short);
	});
});

describe("createAuth", () => {
	it("fails fast without a usable secret", () => {
		const { db } = createTestApp();
		expect(() => createAuth({ db, secret: undefined })).toThrow("BETTER_AUTH_SECRET");
		expect(() => createAuth({ db, secret: "x".repeat(31) })).toThrow("got 31");
	});

	it("keeps public sign-up closed", async () => {
		const { db } = createTestApp();
		const auth = createAuth({ db, secret: TEST_SECRET });
		await expect(auth.api.signUpEmail({ body: account })).rejects.toThrow();
	});
});

describe("createAccountRegistry", () => {
	it("registers an account without signing it in, and finds it by e-mail", async () => {
		const { db } = createTestApp();
		const accounts = createAccountRegistry(db, TEST_SECRET);
		expect(await accounts.findUserIdByEmail(account.email)).toBeNull();
		const userId = await accounts.register(account);
		expect(await accounts.findUserIdByEmail(account.email)).toBe(userId);
		expect(await db.query.session.findMany()).toEqual([]);
	});

	it("lets the registered account sign in on the closed instance", async () => {
		const { db } = createTestApp();
		await createAccountRegistry(db, TEST_SECRET).register(account);
		const auth = createAuth({ db, secret: TEST_SECRET });
		const { email, password } = account;
		const signedIn = await auth.api.signInEmail({ body: { email, password } });
		expect(signedIn.user.email).toBe(email);
		await expect(
			auth.api.signInEmail({ body: { email, password: "senha-errada-123" } }),
		).rejects.toThrow();
	});
});

describe("changePassword", () => {
	it("leaves the user with one session: a new one, for the request that asked", async () => {
		const app = createTestApp();
		const accounts = createTestAccounts(app);
		const userId = await accounts.register(account.email, account.password);
		const session = await accounts.signIn(account.email, account.password);
		await accounts.signIn(account.email, account.password);
		const before = await app.db.query.session.findMany();
		const outcome = await accounts.accountFor(session).changePassword({
			userId,
			currentPassword: account.password,
			newPassword: "senha-inventada-2",
		});
		expect(outcome).toBe("changed");
		const after = await app.db.query.session.findMany();
		expect(before).toHaveLength(2);
		expect(after.map((row) => row.userId)).toEqual([userId]);
		expect(before.map((row) => row.token)).not.toContain(after[0]?.token);
	});
});

/**
 * Guard for the routes the library answers under `/api/auth`. It reads the
 * list from the installed library, so an upgrade that adds a route fails here
 * until someone decides whether the app serves it.
 */
describe("HTTP routes of the auth library", () => {
	const { db } = createTestApp();
	const auth = createAuth({ db, secret: TEST_SECRET, allowSignUp: true });
	const BASE = "http://localhost:3000/api/auth";

	interface LibraryRoute {
		path: string;
		methods: string[];
	}

	function libraryRoutes(): LibraryRoute[] {
		const endpoints = Object.values(auth.api) as {
			path?: string;
			options?: { method?: string | string[] };
		}[];
		return endpoints
			.filter((endpoint) => typeof endpoint.path === "string")
			.map((endpoint) => ({
				path: endpoint.path as string,
				methods: [endpoint.options?.method ?? "GET"].flat(),
			}));
	}

	function ask(path: string, method: string): Promise<Response> {
		const url = BASE + path.replace(/:\w+/g, "valor");
		const body = method === "GET" ? {} : { body: "{}" };
		return auth.handler(
			new Request(url, {
				method,
				headers: {
					"content-type": "application/json",
					origin: "http://localhost:3000",
				},
				...body,
			}),
		);
	}

	it("are the ones this test knows", () => {
		const paths = libraryRoutes().map((route) => route.path);
		expect(paths.length).toBeGreaterThan(25);
		for (const served of SERVED_AUTH_PATHS) expect(paths).toContain(served);
		// Samples of what must be on the list for the test below to mean anything.
		expect(paths).toEqual(
			expect.arrayContaining([
				"/get-session",
				"/verify-password",
				"/change-password",
				"/sign-up/email",
				"/reset-password/:token",
				"/callback/:id",
			]),
		);
	});

	it("answer 404 unless the app serves them", async () => {
		const open: string[] = [];
		for (const route of libraryRoutes()) {
			for (const method of route.methods) {
				const response = await ask(route.path, method);
				if (response.status !== 404) open.push(route.path);
			}
		}
		expect([...new Set(open)].sort()).toEqual([...SERVED_AUTH_PATHS].sort());
	});

	it("do not hand the session, with its token, to whoever is signed in", async () => {
		await createAccountRegistry(db, TEST_SECRET).register(account);
		const { email, password } = account;
		const { headers } = await auth.api.signInEmail({
			body: { email, password },
			returnHeaders: true,
		});
		const cookie = headers
			.getSetCookie()
			.map((each) => each.split(";")[0])
			.join("; ");
		// The cookie is a good one: the server itself reads the session with it.
		const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
		expect(session?.user.email).toBe(email);
		for (const method of ["GET", "POST"]) {
			const response = await auth.handler(
				new Request(`${BASE}/get-session`, {
					method,
					headers: { cookie, origin: "http://localhost:3000" },
				}),
			);
			expect(response.status, method).toBe(404);
			expect(await response.text(), method).toBe("");
		}
	});

	it("answer 404 to other spellings and to paths the library does not have", async () => {
		for (const path of ["/verify-password/", "/VERIFY-PASSWORD", "/nope", ""]) {
			expect((await ask(path, "POST")).status, path).toBe(404);
		}
	});
});
