import type { Locator, Page, Request } from "@playwright/test";
import { ACCOUNT_CLINIC, sessionsUser } from "../support/account-users.ts";
import { axeViolations } from "../support/axe.ts";
import { expect, signIn, test } from "../support/fixtures.ts";
import { layoutProblems } from "../support/layout.ts";
import { openScreen } from "../support/screen.ts";
import { signInDialog } from "../support/session-screen.ts";
import { SIGNED_OUT } from "../support/sessions.ts";

/*
 * "Minha conta": where the account is open, and ending sessions from there.
 * Every test signs in with a user of its own (support/account-users.ts), never
 * with a shared session of the suite, and first ends what an earlier run left.
 */

test.use({ storageState: SIGNED_OUT });

const ACCOUNT_PATH = `/${ACCOUNT_CLINIC.slug}/conta`;
const IPHONE =
	"Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const WINDOWS =
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

const openAccount = (page: Page) => openScreen(page, ACCOUNT_PATH, "Minha conta");

function sessionRows(page: Page): Locator {
	return page.getByRole("region", { name: "Sessões abertas" }).getByRole("listitem");
}

const endOthersButton = (page: Page) =>
	page.getByRole("button", { name: "Encerrar as outras" });

async function endOthers(page: Page): Promise<void> {
	await endOthersButton(page).click();
	const dialog = page.getByRole("dialog", { name: "Encerrar as outras sessões?" });
	await dialog.getByRole("button", { name: "Encerrar" }).click();
	await expect(dialog).toBeHidden();
}

/** Opens the account with no other session: a repeated run finds the earlier ones. */
async function startAlone(page: Page): Promise<void> {
	await openAccount(page);
	await expect(sessionRows(page).first()).toBeVisible();
	if (await endOthersButton(page).isVisible()) await endOthers(page);
	await expect(sessionRows(page)).toHaveCount(1);
}

/** The token of the browser's session, as its cookie carries it. */
async function tokenOf(page: Page): Promise<string> {
	const cookies = await page.context().cookies();
	const cookie = cookies.find(({ name }) => name.endsWith("session_token"));
	if (!cookie) throw new Error("Expected a session cookie.");
	return decodeURIComponent(cookie.value).split(".")[0];
}

test("lists the sessions and ends one: that device has to sign in again @phone", async ({
	page,
	openBrowser,
}, testInfo) => {
	const user = sessionsUser(testInfo.project.name, testInfo.repeatEachIndex, "um");
	await signIn(page, user);
	await startAlone(page);
	const phone = await openBrowser({ storageState: SIGNED_OUT, userAgent: IPHONE });
	await signIn(phone, user);
	const office = await openBrowser({ storageState: SIGNED_OUT, userAgent: WINDOWS });
	await signIn(office, user);
	await openAccount(phone);

	const answers: string[] = [];
	page.on("response", async (response) => {
		if (response.url().includes("/_serverFn/")) answers.push(await response.text());
	});
	const html = await (await page.request.get(ACCOUNT_PATH)).text();
	await openAccount(page);
	await expect(sessionRows(page)).toHaveCount(3);
	const own = sessionRows(page).first();
	await expect(own).toContainText("Este aparelho");
	await expect(own.getByRole("button")).toHaveCount(0);
	const other = sessionRows(page).filter({ hasText: "Safari no iPhone" });
	await expect(other).toContainText(/Entrada: 15\/03\/2027, \d\d:\d\d/);
	await expect(other).toContainText("Último uso: 15/03/2027");
	await expect(sessionRows(page).filter({ hasText: "Chrome no Windows" })).toHaveCount(
		1,
	);
	expect(await axeViolations(page)).toEqual([]);
	for (const width of [320, 390, 1280]) {
		await page.setViewportSize({ width, height: 800 });
		expect(await layoutProblems(page)).toEqual([]);
	}

	// "Cancelar" ends nothing, and the focus comes back.
	const end = other.getByRole("button", { name: /^Encerrar a sessão: Safari/ });
	await end.click();
	const dialog = page.getByRole("dialog", { name: "Encerrar a sessão?" });
	await expect(dialog).toContainText("Safari no iPhone, desde 15/03/2027");
	await dialog.getByRole("button", { name: "Cancelar" }).click();
	await expect(end).toBeFocused();
	await end.click();
	await dialog.getByRole("button", { name: "Encerrar" }).click();
	await expect(page.getByText("Sessão encerrada.")).toBeVisible();
	await expect(sessionRows(page)).toHaveCount(2);
	await expect(other).toHaveCount(0);
	await expect(page.getByRole("heading", { name: "Sessões abertas" })).toBeFocused();

	// No session's token came with the page or with any answer, not even this one's.
	const seen = [html, await page.content(), ...answers].join("\n");
	expect(seen).toContain("Safari no iPhone");
	for (const each of [page, phone, office]) {
		expect(seen).not.toContain(await tokenOf(each));
	}

	// The device whose session ended is asked to sign in at its next action.
	await phone.getByLabel("Senha atual").fill("qualquer-coisa-1");
	await phone.getByLabel("Nova senha", { exact: true }).fill("qualquer-coisa-2");
	await phone.getByLabel("Repita a nova senha").fill("qualquer-coisa-2");
	await phone.getByRole("button", { name: "Alterar senha" }).click();
	await expect(signInDialog(phone)).toBeVisible();
	await phone.goto(ACCOUNT_PATH);
	await expect(phone).toHaveURL(/\/login\?redirect=/);
	// The one left alone goes on.
	await openAccount(office);
	await expect(sessionRows(office)).toHaveCount(2);
});

test("“Encerrar as outras” keeps only this one", async ({
	page,
	openBrowser,
}, testInfo) => {
	const user = sessionsUser(testInfo.project.name, testInfo.repeatEachIndex, "outras");
	await signIn(page, user);
	await startAlone(page);
	await expect(endOthersButton(page)).toHaveCount(0);
	const others = [
		await openBrowser({ storageState: SIGNED_OUT }),
		await openBrowser({ storageState: SIGNED_OUT }),
	];
	for (const other of others) await signIn(other, user);
	await openAccount(page);
	await endOthersButton(page).click();
	const dialog = page.getByRole("dialog", { name: "Encerrar as outras sessões?" });
	await expect(dialog).toContainText("2 sessões serão encerradas.");
	await dialog.getByRole("button", { name: "Encerrar" }).click();
	await expect(page.getByText("2 sessões encerradas.")).toBeVisible();
	await expect(sessionRows(page)).toHaveCount(1);
	for (const other of others) {
		await other.goto(ACCOUNT_PATH);
		await expect(other).toHaveURL(/\/login\?redirect=/);
	}
	await page.reload();
	await expect(sessionRows(page)).toHaveCount(1);
});

test("the id of another person's session ends nothing, and is not told apart from any other", async ({
	page,
	openBrowser,
}, testInfo) => {
	const { project, repeatEachIndex } = testInfo;
	const victim = sessionsUser(project.name, repeatEachIndex, "alheia");
	const theirs = await openBrowser({ storageState: SIGNED_OUT });
	await signIn(theirs, victim);
	await startAlone(theirs);
	const theirOther = await openBrowser({ storageState: SIGNED_OUT });
	await signIn(theirOther, victim);
	await openAccount(theirs);
	// Their own request to end it, read and stopped before it leaves.
	let request: Request | undefined;
	await theirs.route("**/_serverFn/**", (route) => {
		if (route.request().method() !== "POST") return route.continue();
		request = route.request();
		return route.abort("aborted");
	});
	await sessionRows(theirs)
		.getByRole("button", { name: /^Encerrar/ })
		.click();
	await theirs.getByRole("dialog").getByRole("button", { name: "Encerrar" }).click();
	await expect.poll(() => request).toBeDefined();
	if (!request) throw new Error("Expected the request to end the session.");

	// The same request with the session of someone else of the same clinic.
	const attacker = sessionsUser(project.name, repeatEachIndex, "um");
	await signIn(page, attacker);
	const headers = Object.fromEntries(
		Object.entries(request.headers()).filter(
			([name]) =>
				(name.startsWith("x-") &&
					!name.includes("account") &&
					name !== "x-forwarded-for") ||
				["accept", "content-type"].includes(name),
		),
	);
	const body = request.postData() ?? "";
	const answer = (data: string) =>
		page.evaluate(
			async ({ url, headers, data }) => {
				const response = await fetch(url, { method: "POST", headers, body: data });
				return { status: response.status, text: await response.text() };
			},
			{ url: request?.url() ?? "", headers, data },
		);
	const id = /"([A-Za-z0-9]{32})"/.exec(body)?.[1];
	if (!id) throw new Error("Expected the id of the session in the request.");
	const foreign = await answer(body);
	expect(foreign.status).toBe(200);
	// `ok: true`, as the server functions write it: neither was refused.
	expect(foreign.text).toContain('"k":["ok","value"],"v":[{"t":2,"s":2}');
	expect(foreign).toEqual(await answer(body.replace(id, "x".repeat(32))));
	await openAccount(theirOther);
	await expect(sessionRows(theirOther)).toHaveCount(2);
});
