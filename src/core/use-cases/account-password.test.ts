import { beforeEach, describe, expect, it } from "vitest";
import {
	createTestAccounts,
	type TestAccounts,
	type TestSession,
} from "../../test-support/test-accounts.ts";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import { changeOwnPassword } from "./account-password.ts";
import { SessionEndedError } from "./context.ts";

const EMAIL = "teste@example.com";
const OLD_PASSWORD = "senha-inventada-1";
const NEW_PASSWORD = "senha-inventada-2";

let app: TestApp;
let accounts: TestAccounts;
let userId: string;
let session: TestSession;

function change(input: unknown, as: TestSession = session, who: string = userId) {
	return changeOwnPassword(accounts.accountFor(as), { userId: who }, input);
}

const valid = {
	currentPassword: OLD_PASSWORD,
	newPassword: NEW_PASSWORD,
	confirmation: NEW_PASSWORD,
};

beforeEach(async () => {
	app = createTestApp();
	accounts = createTestAccounts(app);
	userId = await accounts.register(EMAIL, OLD_PASSWORD);
	session = await accounts.signIn(EMAIL, OLD_PASSWORD);
});

describe("changeOwnPassword", () => {
	it("replaces the password: the old one no longer signs in, the new one does", async () => {
		await change(valid);
		await expect(accounts.signIn(EMAIL, OLD_PASSWORD)).rejects.toThrow();
		const again = await accounts.signIn(EMAIL, NEW_PASSWORD);
		expect(await accounts.userOf(again)).toBe(userId);
	});

	it("closes the user's other sessions", async () => {
		const otherDevice = await accounts.signIn(EMAIL, OLD_PASSWORD);
		expect(await accounts.userOf(otherDevice)).toBe(userId);
		await change(valid);
		expect(await accounts.userOf(otherDevice)).toBeNull();
	});

	it("refuses a wrong current password and changes nothing", async () => {
		const otherDevice = await accounts.signIn(EMAIL, OLD_PASSWORD);
		await expect(
			change({ ...valid, currentPassword: "senha-errada-123" }),
		).rejects.toThrow("Senha atual incorreta.");
		expect(await accounts.userOf(session)).toBe(userId);
		expect(await accounts.userOf(otherDevice)).toBe(userId);
		await expect(accounts.signIn(EMAIL, NEW_PASSWORD)).rejects.toThrow();
		await accounts.signIn(EMAIL, OLD_PASSWORD);
	});

	it("says nothing more than 'incorreta' about a current password too long to be real", async () => {
		await expect(
			change({ ...valid, currentPassword: "x".repeat(129) }),
		).rejects.toThrow("Senha atual incorreta.");
	});

	it("checks the form before the password, in Portuguese", async () => {
		const refused = async (input: unknown) =>
			change(input).then(
				() => "changed",
				(error) => error.issues?.[0]?.message ?? error.message,
			);
		expect(await refused({ ...valid, currentPassword: "" })).toBe(
			"Informe a senha atual.",
		);
		expect(
			await refused({ ...valid, newPassword: "curta-123", confirmation: "curta-123" }),
		).toBe("A nova senha deve ter pelo menos 10 caracteres.");
		const long = "x".repeat(129);
		expect(await refused({ ...valid, newPassword: long, confirmation: long })).toBe(
			"A nova senha deve ter no máximo 128 caracteres.",
		);
		expect(await refused({ ...valid, confirmation: "senha-inventada-3" })).toBe(
			"A confirmação não é igual à nova senha.",
		);
		expect(
			await refused({
				...valid,
				newPassword: OLD_PASSWORD,
				confirmation: OLD_PASSWORD,
			}),
		).toBe("A nova senha deve ser diferente da atual.");
		expect(await refused(undefined)).not.toBe("changed");
		expect(await refused({ ...valid, newPassword: 1234567890 })).toBe(
			"Informe a nova senha.",
		);
		await accounts.signIn(EMAIL, OLD_PASSWORD);
	});

	it("takes passwords as typed, spaces included", async () => {
		const spaced = "  senha com espaços  ";
		await change({ ...valid, newPassword: spaced, confirmation: spaced });
		await expect(accounts.signIn(EMAIL, spaced.trim())).rejects.toThrow();
		await accounts.signIn(EMAIL, spaced);
	});

	it("leaves every other user's password and sessions alone", async () => {
		const otherEmail = "outra@example.com";
		const otherId = await accounts.register(otherEmail, OLD_PASSWORD);
		const otherSession = await accounts.signIn(otherEmail, OLD_PASSWORD);
		await change(valid);
		expect(await accounts.userOf(otherSession)).toBe(otherId);
		await accounts.signIn(otherEmail, OLD_PASSWORD);
		await expect(accounts.signIn(otherEmail, NEW_PASSWORD)).rejects.toThrow();
	});

	it("never changes the password of a user other than the session's", async () => {
		const otherEmail = "outra@example.com";
		const otherId = await accounts.register(otherEmail, OLD_PASSWORD);
		const refused = await change(valid, session, otherId).catch((error) => error);
		expect(refused).toBeInstanceOf(SessionEndedError);
		expect(refused.message).not.toContain(otherId);
		expect(refused.message).not.toContain(userId);
		await accounts.signIn(otherEmail, OLD_PASSWORD);
		await accounts.signIn(EMAIL, OLD_PASSWORD);
	});

	it("asks to sign in again when the request has no session, changing nothing", async () => {
		const otherDevice = await accounts.signIn(EMAIL, OLD_PASSWORD);
		await expect(change(valid, new Headers())).rejects.toBeInstanceOf(
			SessionEndedError,
		);
		await accounts.signOut(session);
		await expect(change(valid)).rejects.toBeInstanceOf(SessionEndedError);
		expect(await accounts.userOf(otherDevice)).toBe(userId);
		await expect(accounts.signIn(EMAIL, NEW_PASSWORD)).rejects.toThrow();
		await accounts.signIn(EMAIL, OLD_PASSWORD);
	});

	const wrong = { ...valid, currentPassword: "senha-errada-123" };
	async function tenWrongAttempts(from: TestSession) {
		for (let attempt = 0; attempt < 10; attempt++) {
			await expect(change(wrong, from)).rejects.toThrow("Senha atual incorreta.");
		}
	}

	it("stops checking a session after ten attempts in a minute, even with the right password", async () => {
		await tenWrongAttempts(session);
		await expect(change(wrong)).rejects.toThrow("Muitas tentativas");
		await expect(change(valid)).rejects.toThrow("Muitas tentativas");
		await accounts.signIn(EMAIL, OLD_PASSWORD);
	});

	it("ten wrong attempts from one session do not block a correct change from another session", async () => {
		const stolen = await accounts.signIn(EMAIL, OLD_PASSWORD);
		await tenWrongAttempts(stolen);
		await expect(change(wrong, stolen)).rejects.toThrow("Muitas tentativas");
		await change(valid);
		expect(await accounts.userOf(stolen)).toBeNull();
		await accounts.signIn(EMAIL, NEW_PASSWORD);
	});

	it("caps the attempts of all sessions of an account together", async () => {
		// The app's ceiling is thirty a minute (limiter tests); smaller here,
		// because every attempt hashes a password.
		const perSession = { window: 60, max: 2 };
		accounts = createTestAccounts(app, {
			perSession,
			perAccount: { window: 60, max: 4 },
		});
		const [first, second, third] = await Promise.all(
			[1, 2, 3].map(() => accounts.signIn(EMAIL, OLD_PASSWORD)),
		);
		for (const each of [first, first, second, second]) {
			await expect(change(wrong, each)).rejects.toThrow("Senha atual incorreta.");
		}
		await expect(change(valid, third)).rejects.toThrow("Muitas tentativas");
		// Another account is not affected.
		const otherEmail = "outra@example.com";
		const otherId = await accounts.register(otherEmail, OLD_PASSWORD);
		await change(valid, await accounts.signIn(otherEmail, OLD_PASSWORD), otherId);
	});

	it("leaves no session of a sign-in with the old password that races the change", async () => {
		const sessionsLeft = async () =>
			(await app.db.query.session.findMany()).map((row) => row.userId);
		// The change gets to the database first: the sign-in sees the new password.
		const [, late] = await Promise.allSettled([
			change(valid),
			accounts.signIn(EMAIL, OLD_PASSWORD),
		]);
		expect(late.status).toBe("rejected");
		expect(await sessionsLeft()).toEqual([userId]);
		// The sign-in gets there first: its session is closed with the others.
		const current = await accounts.signIn(EMAIL, NEW_PASSWORD);
		const back = {
			...valid,
			currentPassword: NEW_PASSWORD,
			newPassword: OLD_PASSWORD,
			confirmation: OLD_PASSWORD,
		};
		const [early] = await Promise.allSettled([
			accounts.signIn(EMAIL, NEW_PASSWORD),
			change(back, current),
		]);
		expect(early.status).toBe("fulfilled");
		if (early.status === "fulfilled")
			expect(await accounts.userOf(early.value)).toBeNull();
		expect(await sessionsLeft()).toEqual([userId]);
	});

	it("does not count form mistakes as attempts", async () => {
		for (let attempt = 0; attempt < 12; attempt++) {
			await expect(change({ ...valid, confirmation: "" })).rejects.toThrow();
		}
		await change(valid);
	});
});
