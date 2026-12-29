import type { APIRequestContext, Page } from "@playwright/test";
import { CLINIC, OTHER_CLINIC, OTHER_CLINIC_DATA } from "../model/dataset.ts";
import { MAIN_USER, SUITE_PASSWORD } from "../support/accounts.ts";
import { expect, signIn, signOut, test } from "../support/fixtures.ts";
import { accountMenu, askToSignOut } from "../support/screen.ts";
import { hasSession } from "../support/session-screen.ts";
import { OTHER_STATE, SIGNED_OUT } from "../support/sessions.ts";
import { suiteBaseUrl } from "../support/suite-env.ts";

/*
 * Who gets in and what they reach: sign-in and sign-out, the walls between
 * clinics, and the library routes the app keeps closed.
 */

const REFUSED_SIGN_IN = /HTTP 401: POST .*\/api\/auth\/sign-in\/email/;
const WRONG_CREDENTIALS = "E-mail ou senha incorretos.";
const SESSION_ENDED = "Sua sessão terminou. Entre de novo para continuar.";
const NOT_FOUND = "Página não encontrada";
/** The library refuses a state-changing request without an Origin, as a browser never sends one. */
const SAME_ORIGIN = { origin: suiteBaseUrl() };

async function fillSignIn(page: Page, email: string, password: string): Promise<void> {
	await page.goto("/login");
	await page.getByLabel("E-mail").fill(email);
	await page.getByLabel("Senha").fill(password);
	await page.getByRole("button", { name: "Entrar" }).click();
}

/** The page of an address nobody may open: the plain "not found", without the clinic's layout. */
async function expectNoClinicAt(page: Page, path: string): Promise<void> {
	const response = await page.goto(path);
	expect(response?.status()).toBe(404);
	await expect(page.getByRole("heading", { name: NOT_FOUND })).toBeVisible();
	await expect(page).toHaveTitle(`${NOT_FOUND} · GCOP`);
	await expect(
		page.getByRole("navigation", { name: "Navegação principal" }),
	).toHaveCount(0);
	await expect(accountMenu(page)).toHaveCount(0);
}

function attemptSignIn(
	request: APIRequestContext,
	address?: string,
): Promise<{ status(): number }> {
	const headers = address
		? { ...SAME_ORIGIN, "x-forwarded-for": address }
		: SAME_ORIGIN;
	return request.post("/api/auth/sign-in/email", {
		data: { email: MAIN_USER.email, password: "senha-errada-123" },
		headers,
	});
}

test.describe("signed out", () => {
	test.use({ storageState: SIGNED_OUT });

	test("the right password opens the user's clinic @phone @webkit", async ({
		page,
	}) => {
		await page.goto("/login");
		await expect(page).toHaveTitle("Entrar · GCOP");
		await signIn(page, MAIN_USER);
		await expect(page).toHaveTitle(`Início · ${CLINIC.name} · GCOP`);
		expect(new URL(page.url()).pathname).toBe(`/${CLINIC.slug}`);
	});

	test("a wrong password and an unknown e-mail get the same message", async ({
		page,
		expectProblem,
	}) => {
		expectProblem(REFUSED_SIGN_IN);
		await fillSignIn(page, MAIN_USER.email, "senha-errada-123");
		await expect(page.getByRole("alert")).toHaveText(WRONG_CREDENTIALS);
		await expect(page.getByRole("button", { name: "Entrar" })).toBeEnabled();
		await fillSignIn(page, "ninguem@example.com", SUITE_PASSWORD);
		await expect(page.getByRole("alert")).toHaveText(WRONG_CREDENTIALS);
		expect(await hasSession(page.request)).toBe(false);
	});

	test("every address asks for sign-in first", async ({ page }) => {
		for (const path of [
			"/",
			`/${CLINIC.slug}`,
			`/${CLINIC.slug}/atendimentos?month=2027-02`,
		]) {
			await page.goto(path);
			await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
			expect(new URL(page.url()).pathname).toBe("/login");
			// Nobody was using the app: there is no session to say it ended.
			await expect(page.getByText(SESSION_ENDED)).toHaveCount(0);
		}
		await expect(page.getByText("Paciente Teste")).toHaveCount(0);
	});

	test("only the app's own address says that the session ended", async ({ page }) => {
		for (const ended of ["1", "<b>", "%22true%22", "false"]) {
			await page.goto(`/login?ended=${ended}`);
			await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
			await expect(page.locator("body")).not.toHaveAttribute("aria-busy", "true");
			await expect(page.getByText(SESSION_ENDED), ended).toHaveCount(0);
		}
		await page.goto("/login?ended=true");
		await expect(page.getByText(SESSION_ENDED)).toBeVisible();
	});

	test("after signing in, the page asked for opens @phone @webkit", async ({
		page,
	}) => {
		const asked = `/${CLINIC.slug}/atendimentos?month=2027-02`;
		await page.goto(asked);
		await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
		await page.getByLabel("E-mail").fill(MAIN_USER.email);
		await page.getByLabel("Senha").fill(SUITE_PASSWORD);
		await page.getByRole("button", { name: "Entrar" }).click();
		await expect(
			page.getByRole("heading", { name: "Atendimentos", level: 1 }),
		).toBeVisible();
		const landed = new URL(page.url());
		expect(`${landed.pathname}${landed.search}`).toBe(asked);
	});

	test("a session that ends while moving between screens says so and comes back to the screen @phone @webkit", async ({
		page,
	}) => {
		await signIn(page, MAIN_USER);
		await page.context().clearCookies();
		await page
			.getByRole("navigation", { name: "Navegação principal" })
			.getByRole("link", { name: "Atendimentos" })
			.click();
		await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
		await expect(page.getByText(SESSION_ENDED)).toBeVisible();
		await page.getByLabel("E-mail").fill(MAIN_USER.email);
		await page.getByLabel("Senha").fill(SUITE_PASSWORD);
		await page.getByRole("button", { name: "Entrar" }).click();
		await expect(
			page.getByRole("heading", { name: "Atendimentos", level: 1 }),
		).toBeVisible();
		expect(new URL(page.url()).pathname).toBe(`/${CLINIC.slug}/atendimentos`);
	});

	test("a way back that leaves the app, or the user's clinics, lands on the clinic's home", async ({
		page,
	}) => {
		for (const redirect of [
			"//evil.example",
			"https://evil.example/exemplo",
			"/\\evil.example",
			`/${OTHER_CLINIC.slug}/pacientes`,
			`/${CLINIC.slug}/../login`,
		]) {
			await page.goto(`/login?redirect=${encodeURIComponent(redirect)}`);
			await page.getByLabel("E-mail").fill(MAIN_USER.email);
			await page.getByLabel("Senha").fill(SUITE_PASSWORD);
			await page.getByRole("button", { name: "Entrar" }).click();
			await expect(page.getByRole("heading", { name: "Início" })).toBeVisible();
			const landed = new URL(page.url());
			expect(landed.origin, redirect).toBe(suiteBaseUrl());
			expect(landed.pathname, redirect).toBe(`/${CLINIC.slug}`);
			// Signed in again by the next round: start each one without a session.
			await page.context().clearCookies();
		}
	});

	test("signing out asks first and ends the session @phone @webkit", async ({
		page,
	}) => {
		await signIn(page, MAIN_USER);
		expect(await hasSession(page.request)).toBe(true);
		// One "Sair" per layout, in the account menu.
		await expect(accountMenu(page)).toHaveCount(1);
		// A slip of the thumb is undone with "Cancelar".
		const asking = await askToSignOut(page);
		await asking.getByRole("button", { name: "Cancelar" }).click();
		await expect(asking).toBeHidden();
		await expect(page.getByRole("heading", { name: "Início" })).toBeVisible();

		await signOut(page);
		await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
		expect(await hasSession(page.request)).toBe(false);
		await page.goto(`/${CLINIC.slug}`);
		await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
	});

	test("the eleventh sign-in attempt of one address is refused; another address is not", async ({
		request,
	}) => {
		for (let attempt = 1; attempt <= 10; attempt += 1) {
			expect((await attemptSignIn(request)).status(), `attempt ${attempt}`).toBe(401);
		}
		expect((await attemptSignIn(request)).status()).toBe(429);
		// The server counts attempts per X-Forwarded-For, taking the header as sent:
		// that is why each test of this suite, with an address of its own, never
		// trips the limit. It is no guarantee for production: the limit only holds
		// if the reverse proxy overwrites the header (see roadmap, phase 10).
		expect((await attemptSignIn(request, "10.251.0.1")).status()).toBe(401);
	});

	test("nobody can sign up over HTTP", async ({ request }) => {
		const answer = await request.post("/api/auth/sign-up/email", {
			data: {
				email: "nova@example.com",
				password: SUITE_PASSWORD,
				name: "Pessoa Nova",
			},
			headers: SAME_ORIGIN,
		});
		expect(answer.status()).toBe(404);
		// And the account was not created behind the 404.
		const signedIn = await request.post("/api/auth/sign-in/email", {
			data: { email: "nova@example.com", password: SUITE_PASSWORD },
			headers: SAME_ORIGIN,
		});
		expect(signedIn.status()).toBe(401);
	});
});

test("the login screen with a session open goes on to the clinic @phone", async ({
	page,
}) => {
	await page.goto("/login");
	await expect(page.getByRole("heading", { name: "Início" })).toBeVisible();
	await expect(page).toHaveTitle(`Início · ${CLINIC.name} · GCOP`);
	await expect(page.getByRole("button", { name: "Entrar" })).toHaveCount(0);
	expect(new URL(page.url()).pathname).toBe(`/${CLINIC.slug}`);
});

test("the login screen with a session open follows a way back only inside the user's clinics", async ({
	page,
}) => {
	await page.goto(
		`/login?redirect=${encodeURIComponent(`/${CLINIC.slug}/resumo?year=2026`)}`,
	);
	await expect(
		page.getByRole("heading", { name: "Resumo mensal", level: 1 }),
	).toBeVisible();
	expect(new URL(page.url()).search).toBe("?year=2026");
	await page.goto(`/login?redirect=${encodeURIComponent("//evil.example/x")}`);
	await expect(page.getByRole("heading", { name: "Início" })).toBeVisible();
	expect(new URL(page.url()).origin).toBe(suiteBaseUrl());
});

test.describe("between clinics", () => {
	test("an unknown clinic and another clinic's address are both 'not found' @phone", async ({
		page,
		expectProblem,
	}) => {
		expectProblem(/HTTP 404: GET /);
		await expectNoClinicAt(page, "/clinica-que-nao-existe");
		await expectNoClinicAt(page, `/${OTHER_CLINIC.slug}`);
		await expectNoClinicAt(page, `/${OTHER_CLINIC.slug}/pacientes`);
		await expect(page.getByText(OTHER_CLINIC_DATA.patient)).toHaveCount(0);
	});

	test("the other clinic's user opens her clinic and none of this one", async ({
		openBrowser,
		expectProblem,
	}) => {
		expectProblem(/HTTP 404: GET /);
		const other = await openBrowser({ storageState: OTHER_STATE });
		await other.goto("/");
		await expect(other).toHaveTitle(`Início · ${OTHER_CLINIC.name} · GCOP`);
		for (const path of ["", "/pacientes", "/resumo/2027-03", "/configuracoes"]) {
			await expectNoClinicAt(other, `/${CLINIC.slug}${path}`);
		}
		await other.goto(`/${OTHER_CLINIC.slug}/pacientes`);
		await expect(
			other.getByRole("link", { name: OTHER_CLINIC_DATA.patient }),
		).toBeVisible();
		await expect(other.getByText("Paciente Teste")).toHaveCount(0);
		await expect(other.getByText(MAIN_USER.name)).toHaveCount(0);
	});

	test("addresses the system keeps for itself are never a clinic", async ({
		page,
		expectProblem,
	}) => {
		expectProblem(/HTTP 404: GET /);
		for (const slug of ["api", "assets", "static", "public", "logout", "well-known"]) {
			await expectNoClinicAt(page, `/${slug}`);
		}
	});
});

test.describe("library routes", () => {
	const CLOSED: [method: "GET" | "POST", path: string][] = [
		["GET", "/get-session"],
		["POST", "/get-session"],
		["POST", "/sign-up/email"],
		["POST", "/change-password"],
		["POST", "/verify-password"],
		["POST", "/verify-password/"],
		["POST", "/update-user"],
		["POST", "/change-email"],
		["POST", "/delete-user"],
		["GET", "/delete-user/callback"],
		["GET", "/list-sessions"],
		["GET", "/list-accounts"],
		["GET", "/account-info"],
		["POST", "/revoke-session"],
		["POST", "/revoke-sessions"],
		["POST", "/revoke-other-sessions"],
		["POST", "/update-session"],
		["POST", "/request-password-reset"],
		["POST", "/reset-password"],
		["GET", "/reset-password/abc"],
		["POST", "/sign-in/social"],
		["GET", "/callback/google"],
		["POST", "/link-social"],
		["POST", "/unlink-account"],
		["POST", "/refresh-token"],
		["POST", "/get-access-token"],
		["POST", "/send-verification-email"],
		["GET", "/verify-email"],
	];
	const body = { password: SUITE_PASSWORD, newPassword: "x".repeat(12), token: "x" };

	async function statusOf(
		request: APIRequestContext,
		method: "GET" | "POST",
		path: string,
	): Promise<number> {
		const data = method === "GET" ? undefined : body;
		const answer = await request.fetch(`/api/auth${path}`, {
			method,
			data,
			headers: SAME_ORIGIN,
		});
		return answer.status();
	}

	// With the signed-in session: these routes are closed to members too.
	test("only sign-in, sign-out, ok and error answer", async ({ page }) => {
		const open: string[] = [];
		for (const [method, path] of CLOSED) {
			const status = await statusOf(page.request, method, path);
			if (status !== 404) open.push(`${method} ${path} answered ${status}`);
		}
		expect(open).toEqual([]);
		expect(await statusOf(page.request, "GET", "/ok")).toBe(200);
		expect(await statusOf(page.request, "GET", "/error")).toBe(200);
		// The 404s above were not for want of a session.
		expect(await hasSession(page.request)).toBe(true);
	});
});
