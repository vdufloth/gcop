import { beforeEach, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import type { AccountRegistry, NewAccount } from "../ports/index.ts";
import {
	grantClinicAccess,
	landingAfterSignIn,
	listUserClinics,
	signInLanding,
} from "./clinic-access.ts";

/** Accounts kept in memory; `seedClinic` creates the matching user rows. */
class FakeAccountRegistry implements AccountRegistry {
	readonly registered: NewAccount[] = [];
	private readonly userIds = new Map<string, string>();
	private readonly app: TestApp;

	constructor(app: TestApp) {
		this.app = app;
	}

	async findUserIdByEmail(email: string): Promise<string | null> {
		return this.userIds.get(email) ?? null;
	}

	async register(account: NewAccount): Promise<string> {
		const userId = `user-${this.userIds.size + 1}`;
		// Memberships reference the user table, so the user must exist for real.
		await this.app.seedClinic(`apoio-${this.userIds.size + 1}`, userId);
		this.userIds.set(account.email, userId);
		this.registered.push(account);
		return userId;
	}
}

let app: TestApp;
let accounts: FakeAccountRegistry;

const grant = {
	email: "  Pessoa@Example.TEST ",
	name: "Pessoa Teste",
	clinicSlug: "exemplo",
	clinicName: "Clínica Exemplo",
	role: "owner",
};
const password = async () => "senha-inventada-1";

beforeEach(() => {
	app = createTestApp();
	accounts = new FakeAccountRegistry(app);
});

describe("grantClinicAccess", () => {
	it("creates the clinic with the defaults, the account and the membership", async () => {
		const result = await grantClinicAccess(
			{ repos: app.repos, accounts },
			grant,
			password,
		);
		expect(result).toEqual({
			clinicSlug: "exemplo",
			email: "pessoa@example.test",
			clinicCreated: true,
			accountCreated: true,
			accessGranted: true,
		});
		expect(accounts.registered[0]?.email).toBe("pessoa@example.test");
		expect(await app.repos.clinics.findBySlug("exemplo")).toMatchObject({
			name: "Clínica Exemplo",
			taxRateBps: 600,
			followUpAlertDays: 15,
			timeZone: "America/Sao_Paulo",
		});
	});

	it("changes nothing when run again, and never asks for the password", async () => {
		await grantClinicAccess({ repos: app.repos, accounts }, grant, password);
		const again = await grantClinicAccess({ repos: app.repos, accounts }, grant, () => {
			throw new Error("password asked");
		});
		expect(again).toMatchObject({
			clinicCreated: false,
			accountCreated: false,
			accessGranted: false,
		});
	});

	it("checks the password before writing anything", async () => {
		const short = grantClinicAccess(
			{ repos: app.repos, accounts },
			grant,
			async () => "curta",
		);
		await expect(short).rejects.toThrow("A senha deve ter entre 10 e 128 caracteres");
		expect(await app.repos.clinics.findBySlug("exemplo")).toBeNull();
		expect(accounts.registered).toEqual([]);
	});

	it("refuses a malformed slug, e-mail or role", async () => {
		const ports = { repos: app.repos, accounts };
		await expect(
			grantClinicAccess(ports, { ...grant, clinicSlug: "Exemplo 1" }, password),
		).rejects.toThrow("endereço da clínica");
		await expect(
			grantClinicAccess(ports, { ...grant, email: "sem-arroba" }, password),
		).rejects.toThrow("E-mail inválido.");
		await expect(
			grantClinicAccess(ports, { ...grant, role: "root" }, password),
		).rejects.toThrow("Papel inválido");
	});

	it("rolls the clinic back when the membership cannot be written", async () => {
		const ghost: AccountRegistry = {
			findUserIdByEmail: async () => "user-that-does-not-exist",
			register: async () => "unused",
		};
		const failing = grantClinicAccess(
			{ repos: app.repos, accounts: ghost },
			grant,
			password,
		);
		await expect(failing).rejects.toThrow(/FOREIGN KEY/);
		expect(await app.repos.clinics.findBySlug("exemplo")).toBeNull();
	});
});

describe("listUserClinics", () => {
	it("lists only the user's clinics, by name", async () => {
		await app.seedClinic("zeta", "user-1");
		await app.repos.clinics.insert({
			id: "clinic-a",
			slug: "agata",
			name: "Ágata",
			timeZone: "America/Sao_Paulo",
			taxRateBps: 600,
			followUpAlertDays: 15,
			theme: "menta",
			transferDueDay: 10,
		});
		await app.repos.clinics.addMember("clinic-a", "user-1", "admin");
		await app.seedClinic("outra", "user-2");
		const slugs = (await listUserClinics(app.repos, "user-1")).map(
			(clinic) => clinic.slug,
		);
		expect(slugs).toEqual(["agata", "zeta"]);
	});
});

describe("landingAfterSignIn", () => {
	it("returns to a screen of the user's own clinic", async () => {
		await app.seedClinic("exemplo", "user-1");
		expect(
			await landingAfterSignIn(app.repos, "user-1", "/exemplo/resumo?year=2027"),
		).toBe("/exemplo/resumo?year=2027");
	});

	it("lands on / for another clinic, another site or nothing", async () => {
		await app.seedClinic("exemplo", "user-1");
		await app.seedClinic("outra", "user-2");
		for (const raw of ["/outra/resumo", "//evil.com", "https://evil.com", undefined]) {
			expect(await landingAfterSignIn(app.repos, "user-1", raw)).toBe("/");
		}
	});
});

describe("signInLanding", () => {
	/** user-1 in "zeta" and "exemplo" (in that order of creation). */
	async function twoClinics() {
		await app.seedClinic("zeta", "user-1");
		await app.repos.clinics.insert({
			id: "clinic-exemplo",
			slug: "exemplo",
			name: "Clínica exemplo",
			timeZone: "America/Sao_Paulo",
			taxRateBps: 600,
			followUpAlertDays: 15,
			theme: "lavanda",
			transferDueDay: 10,
		});
		await app.repos.clinics.addMember("clinic-exemplo", "user-1", "admin");
	}

	it("names the clinic of the page asked for", async () => {
		await twoClinics();
		expect(await signInLanding(app.repos, "user-1", "/zeta/resumo")).toEqual({
			landing: "/zeta/resumo",
			clinicSlug: "zeta",
		});
	});

	it("for /, names the clinic / opens: the first by name", async () => {
		await twoClinics();
		await app.seedClinic("outra", "user-2");
		for (const raw of [undefined, "/outra/resumo", "//evil.com"]) {
			expect(await signInLanding(app.repos, "user-1", raw)).toEqual({
				landing: "/",
				clinicSlug: "exemplo",
			});
		}
	});

	it("names no clinic for a user without one", async () => {
		await app.seedClinic("exemplo", "user-1");
		const noClinics = {
			clinics: { ...app.repos.clinics, listForUser: async () => [] },
		};
		expect(await signInLanding(noClinics, "user-9", "/exemplo")).toEqual({
			landing: "/",
			clinicSlug: null,
		});
	});
});
