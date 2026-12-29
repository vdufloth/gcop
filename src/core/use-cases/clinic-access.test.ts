import { beforeEach, describe, expect, it } from "vitest";
import {
	createTestAccessStore,
	createTestAccounts,
} from "../../test-support/test-accounts.ts";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import type { AccessStore, Repositories } from "../ports/index.ts";
import {
	grantClinicAccess,
	landingAfterSignIn,
	listUserClinics,
	signInLanding,
} from "./clinic-access.ts";

let app: TestApp;
let store: AccessStore;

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
	store = createTestAccessStore(app);
});

/** Nothing of a grant that failed is left: no account, clinic or membership. */
async function expectNothingWritten(): Promise<void> {
	expect(await app.db.query.user.findMany()).toEqual([]);
	expect(await app.db.query.account.findMany()).toEqual([]);
	expect(await app.db.query.clinics.findMany()).toEqual([]);
	expect(await app.db.query.expenseGroups.findMany()).toEqual([]);
}

/** The store with one part of its transactions replaced, to fail there. */
function failingStore(
	broken: (tx: { repos: Repositories }) => { repos: Repositories },
): AccessStore {
	return {
		accounts: store.accounts,
		transaction: (work) =>
			store.transaction((tx) => work({ accounts: tx.accounts, ...broken(tx) })),
	};
}

const diskFull = async () => {
	throw new Error("disk full");
};

describe("grantClinicAccess", () => {
	it("creates the clinic with the defaults, the account and the membership", async () => {
		const result = await grantClinicAccess(store, grant, password);
		expect(result).toEqual({
			clinicSlug: "exemplo",
			email: "pessoa@example.test",
			clinicCreated: true,
			accountCreated: true,
			accessGranted: true,
		});
		const clinic = await app.repos.clinics.findBySlug("exemplo");
		expect(clinic).toMatchObject({
			name: "Clínica Exemplo",
			taxRateBps: 600,
			followUpAlertDays: 15,
			timeZone: "America/Sao_Paulo",
		});
		const userId = await store.accounts.findUserIdByEmail("pessoa@example.test");
		expect(await app.repos.clinics.roleOf(clinic?.id ?? "", userId ?? "")).toBe(
			"owner",
		);
	});

	it("creates an account that signs in, and leaves no session open", async () => {
		await grantClinicAccess(store, grant, password);
		expect(await app.db.query.session.findMany()).toEqual([]);
		const accounts = createTestAccounts(app);
		const session = await accounts.signIn("pessoa@example.test", await password());
		expect(await accounts.userOf(session)).toBe(
			await store.accounts.findUserIdByEmail("pessoa@example.test"),
		);
	});

	it("changes nothing when run again, and never asks for the password", async () => {
		await grantClinicAccess(store, grant, password);
		const again = await grantClinicAccess(store, grant, () => {
			throw new Error("password asked");
		});
		expect(again).toMatchObject({
			clinicCreated: false,
			accountCreated: false,
			accessGranted: false,
		});
	});

	it("asks for the password with no transaction open", async () => {
		// A repository used inside one would throw.
		await grantClinicAccess(store, grant, async () => {
			await app.repos.clinics.findBySlug("exemplo");
			return password();
		});
		expect(await app.repos.clinics.findBySlug("exemplo")).not.toBeNull();
	});

	it("checks the password before writing anything", async () => {
		const short = grantClinicAccess(store, grant, async () => "curta");
		await expect(short).rejects.toThrow("A senha deve ter entre 10 e 128 caracteres");
		await expectNothingWritten();
	});

	it("refuses a malformed slug, e-mail or role", async () => {
		await expect(
			grantClinicAccess(store, { ...grant, clinicSlug: "Exemplo 1" }, password),
		).rejects.toThrow("endereço da clínica");
		await expect(
			grantClinicAccess(store, { ...grant, email: "sem-arroba" }, password),
		).rejects.toThrow("E-mail inválido.");
		await expect(
			grantClinicAccess(store, { ...grant, role: "root" }, password),
		).rejects.toThrow("Papel inválido");
	});

	it("leaves no account behind when the clinic cannot be written", async () => {
		const failing = failingStore(({ repos }) => ({
			repos: { ...repos, clinics: { ...repos.clinics, insert: diskFull } },
		}));
		await expect(grantClinicAccess(failing, grant, password)).rejects.toThrow(
			"disk full",
		);
		await expectNothingWritten();
	});

	it("leaves neither account nor clinic when the membership cannot be written", async () => {
		const failing = failingStore(({ repos }) => ({
			repos: { ...repos, clinics: { ...repos.clinics, addMember: diskFull } },
		}));
		await expect(grantClinicAccess(failing, grant, password)).rejects.toThrow(
			"disk full",
		);
		await expectNothingWritten();
		// Nothing in the way of trying again.
		expect(await grantClinicAccess(store, grant, password)).toMatchObject({
			accountCreated: true,
			clinicCreated: true,
			accessGranted: true,
		});
	});

	it("leaves no clinic behind when the account cannot be created", async () => {
		// Another account of this e-mail appears while the password is typed.
		const late = grantClinicAccess(store, grant, async () => {
			await createTestAccounts(app).register("pessoa@example.test", "outra-senha-1");
			return password();
		});
		await expect(late).rejects.toThrow();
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
