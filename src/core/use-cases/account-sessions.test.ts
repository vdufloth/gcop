import { beforeEach, describe, expect, it } from "vitest";
import {
	createTestAccounts,
	type TestAccounts,
	type TestSession,
} from "../../test-support/test-accounts.ts";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import type { Clinic } from "../ports/index.ts";
import {
	endOtherSessions,
	endOwnSession,
	listOwnSessions,
} from "./account-sessions.ts";
import { SessionEndedError } from "./context.ts";

const EMAIL = "teste@example.com";
const OTHER_EMAIL = "outra@example.com";
const PASSWORD = "senha-inventada-1";
const CHROME_ON_WINDOWS =
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
const FIREFOX_ON_LINUX =
	"Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0";
const DAY = 86_400_000;

let app: TestApp;
let accounts: TestAccounts;
let clinic: Clinic;
let userId: string;
let here: TestSession;

beforeEach(async () => {
	app = createTestApp();
	accounts = createTestAccounts(app);
	clinic = (await app.seedClinic("exemplo", "conta-a")).clinic;
	userId = await accounts.register(EMAIL, PASSWORD);
	here = await accounts.signIn(EMAIL, PASSWORD, CHROME_ON_WINDOWS);
});

const list = (as: TestSession = here, who = userId) =>
	listOwnSessions(accounts.accountFor(as), { userId: who, clinic });
const end = (input: unknown, as: TestSession = here, who = userId) =>
	endOwnSession(accounts.accountFor(as), { userId: who }, input);
const endOthers = (as: TestSession = here, who = userId) =>
	endOtherSessions(accounts.accountFor(as), { userId: who });

/** The id of the session the given browser has. */
async function idOf(session: TestSession, who = userId): Promise<string> {
	const own = (await list(session, who)).find((each) => each.isCurrent);
	if (!own) throw new Error("The session of the request must be listed.");
	return own.id;
}

describe("listOwnSessions", () => {
	it("lists the user's sessions, this one first and then the latest used", async () => {
		const old = await accounts.signIn(EMAIL, PASSWORD, FIREFOX_ON_LINUX);
		const recent = await accounts.signIn(EMAIL, PASSWORD);
		await accounts.setTimes(old, {
			createdAt: new Date("2027-03-10T17:05:00Z"),
			updatedAt: new Date("2027-03-13T01:00:00Z"),
			expiresAt: new Date(Date.now() + 5 * DAY),
		});
		await accounts.setTimes(recent, { updatedAt: new Date("2090-01-01T12:00:00Z") });

		const sessions = await list();
		expect(sessions.map(({ device }) => device)).toEqual([
			"Chrome no Windows",
			"Aparelho não identificado",
			"Firefox no Linux",
		]);
		expect(sessions.map(({ isCurrent }) => isCurrent)).toEqual([true, false, false]);
		// In the clinic's time zone: 01:00 UTC is still the day before.
		expect(sessions[2]).toMatchObject({
			startedAt: { date: "2027-03-10", time: "14:05" },
			lastUsedOn: "2027-03-12",
		});
	});

	it("never gives a token, an address or the browser's own text", async () => {
		await accounts.signIn(EMAIL, PASSWORD, FIREFOX_ON_LINUX);
		const sessions = await list();
		for (const each of sessions) {
			expect(Object.keys(each).sort()).toEqual([
				"device",
				"id",
				"isCurrent",
				"lastUsedOn",
				"startedAt",
			]);
		}
		const sent = JSON.stringify(sessions);
		const stored = await app.db.query.session.findMany();
		expect(stored).toHaveLength(2);
		for (const { token } of stored) expect(sent).not.toContain(token);
		expect(sent).not.toContain("Mozilla");
	});

	it("gives an id that does not sign in", async () => {
		const id = await idOf(here);
		const cookie = here.get("cookie") ?? "";
		const [{ token }] = await app.db.query.session.findMany();
		expect(cookie).toContain(token);
		const forged = new Headers({ cookie: cookie.replace(token, id) });
		expect(await accounts.userOf(forged)).toBeNull();
	});

	it("still answers a session opened days ago", async () => {
		// The library's own list refuses one older than a day.
		await accounts.setTimes(here, { createdAt: new Date(Date.now() - 3 * DAY) });
		expect(await list()).toHaveLength(1);
	});

	it("leaves out expired sessions and other people's", async () => {
		const expired = await accounts.signIn(EMAIL, PASSWORD);
		await accounts.setTimes(expired, { expiresAt: new Date(Date.now() - 1000) });
		await accounts.register(OTHER_EMAIL, PASSWORD);
		await accounts.signIn(OTHER_EMAIL, PASSWORD);
		expect(await list()).toHaveLength(1);
	});

	it("asks to sign in again without a session, or with another user's", async () => {
		const otherId = await accounts.register(OTHER_EMAIL, PASSWORD);
		await expect(list(new Headers())).rejects.toBeInstanceOf(SessionEndedError);
		await expect(list(here, otherId)).rejects.toBeInstanceOf(SessionEndedError);
	});
});

describe("endOwnSession", () => {
	it("ends the other device at once and leaves the rest", async () => {
		const lost = await accounts.signIn(EMAIL, PASSWORD);
		const kept = await accounts.signIn(EMAIL, PASSWORD);
		const id = await idOf(lost);
		await end({ id });
		expect(await accounts.userOf(lost)).toBeNull();
		expect(await accounts.userOf(kept)).toBe(userId);
		expect(await accounts.userOf(here)).toBe(userId);
		// Asked again (two taps, another tab): already done.
		await end({ id });
		expect(await list()).toHaveLength(2);
	});

	it("neither ends nor tells of another person's session", async () => {
		const otherId = await accounts.register(OTHER_EMAIL, PASSWORD);
		const other = await accounts.signIn(OTHER_EMAIL, PASSWORD);
		const id = await idOf(other, otherId);
		// The same answer as for an id that never existed.
		expect(await end({ id })).toEqual(await end({ id: "nunca-existiu" }));
		expect(await accounts.userOf(other)).toBe(otherId);
		// Nor by saying to be them.
		await expect(end({ id }, here, otherId)).rejects.toBeInstanceOf(SessionEndedError);
		expect(await accounts.userOf(other)).toBe(otherId);
	});

	it("does not end the session it comes from", async () => {
		await expect(end({ id: await idOf(here) })).rejects.toThrow("use “Sair”");
		expect(await accounts.userOf(here)).toBe(userId);
	});

	it("refuses what is not an id", async () => {
		for (const input of [{}, { id: "" }, { id: 7 }, { id: "x".repeat(129) }]) {
			await expect(end(input)).rejects.toThrow("Escolha a sessão a encerrar.");
		}
	});

	it("asks to sign in again when this session was the one ended", async () => {
		const other = await accounts.signIn(EMAIL, PASSWORD);
		const id = await idOf(other);
		await end({ id: await idOf(here) }, other);
		await expect(end({ id })).rejects.toBeInstanceOf(SessionEndedError);
		expect(await accounts.userOf(other)).toBe(userId);
	});
});

describe("endOtherSessions", () => {
	it("ends every other session of the user, and says how many", async () => {
		const others = [
			await accounts.signIn(EMAIL, PASSWORD),
			await accounts.signIn(EMAIL, PASSWORD),
		];
		const expired = await accounts.signIn(EMAIL, PASSWORD);
		await accounts.setTimes(expired, { expiresAt: new Date(Date.now() - 1000) });
		const otherId = await accounts.register(OTHER_EMAIL, PASSWORD);
		const stranger = await accounts.signIn(OTHER_EMAIL, PASSWORD);

		expect(await endOthers()).toEqual({ ended: 2 });
		for (const each of others) expect(await accounts.userOf(each)).toBeNull();
		expect(await accounts.userOf(here)).toBe(userId);
		expect(await accounts.userOf(stranger)).toBe(otherId);
		expect(await endOthers()).toEqual({ ended: 0 });
	});

	it("does nothing for a request without a session of that user", async () => {
		const otherId = await accounts.register(OTHER_EMAIL, PASSWORD);
		const stranger = await accounts.signIn(OTHER_EMAIL, PASSWORD);
		await expect(endOthers(new Headers())).rejects.toBeInstanceOf(SessionEndedError);
		await expect(endOthers(here, otherId)).rejects.toBeInstanceOf(SessionEndedError);
		expect(await accounts.userOf(stranger)).toBe(otherId);
	});
});
