import { describe, expect, it } from "vitest";
import { createTestApp } from "../../test-support/test-app.ts";
import { createAccountRegistry } from "./accounts.ts";
import { assertAuthSecret, createAuth } from "./auth.ts";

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
