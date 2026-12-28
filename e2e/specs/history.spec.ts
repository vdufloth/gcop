import type { Locator, Page } from "@playwright/test";
import { CLINIC, EXPENSE_CATEGORIES, EXPENSE_GROUP_ORDER } from "../model/dataset.ts";
import {
	LONG_APPOINTMENTS,
	LONG_MONTH,
	OPEN_APPOINTMENTS,
} from "../support/appointment-workshop-data.ts";
import { expect, test } from "../support/fixtures.ts";
import { openPatientTab } from "../support/health-form-screen.ts";
import {
	openPatients,
	patientLinks,
	searchPatients,
} from "../support/patient-screen.ts";
import {
	PAGED_PATIENT_PREFIX,
	PAGED_PATIENTS,
	WIDE_PATIENT,
} from "../support/patient-workshop-data.ts";
import { expectMonth, openScreen, recordRows, showMore } from "../support/screen.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * What the browser's "back" undoes, and what a list finds again: the month and
 * the tab step back, the filters do not; the rows, the search and the scroll
 * position are where they were. Read-only.
 */

const HOME = `/${CLINIC.slug}`;
/** Longer than the time in which changes in a row count as one step. */
const ANOTHER_STEP = 1700;

function monthButton(page: Page, name: "Próximo mês" | "Mês anterior") {
	return page.getByRole("button", { name });
}

function historyLength(page: Page): Promise<number> {
	return page.evaluate(() => window.history.length);
}

/** Every request to the server takes this long from now on. */
async function slowDown(page: Page, milliseconds: number): Promise<void> {
	await page.route("**/_serverFn/**", async (route) => {
		await new Promise((done) => setTimeout(done, milliseconds));
		await route.continue();
	});
}

test.describe("months and tabs step back", () => {
	test("back undoes a month, screen and selectors, and leaves the filters alone @phone", async ({
		page,
		isPhone,
	}) => {
		await openScreen(page, `${HOME}/atendimentos?month=2027-02`, "Atendimentos");
		await monthButton(page, "Próximo mês").click();
		await expect(page).toHaveURL(/month=2027-03/);
		await page.waitForTimeout(ANOTHER_STEP);
		await monthButton(page, "Próximo mês").click();
		await expect(page).toHaveURL(/month=2027-04/);

		const before = await historyLength(page);
		if (isPhone) await page.getByRole("button", { name: "Filtros" }).click();
		await page.getByLabel("Situação").selectOption({ label: "Pago" });
		await expect(page).toHaveURL(/month=2027-04&status=/);
		expect(await historyLength(page)).toBe(before);

		await page.goBack();
		await expect(page).toHaveURL(/month=2027-03$/);
		await expectMonth(page, "Ir para o mês", "2027-03");
		await expect(page.getByLabel("Situação")).toHaveValue("");
		await expect(recordRows(page).first()).toContainText("/03/2027");
		await page.goBack();
		await expectMonth(page, "Ir para o mês", "2027-02");
		await page.goForward();
		await expectMonth(page, "Ir para o mês", "2027-03");
	});

	test("months in a row are one step, and there and back is none", async ({ page }) => {
		await openScreen(page, `${HOME}/atendimentos?month=2027-02`, "Atendimentos");
		const before = await historyLength(page);
		for (let step = 0; step < 4; step += 1) {
			await monthButton(page, "Próximo mês").click();
		}
		await expect(page).toHaveURL(/month=2027-06/);
		expect(await historyLength(page)).toBe(before + 1);
		await page.goBack();
		await expectMonth(page, "Ir para o mês", "2027-02");

		await page.waitForTimeout(ANOTHER_STEP);
		await monthButton(page, "Próximo mês").click();
		await expect(page).toHaveURL(/month=2027-03/);
		await monthButton(page, "Mês anterior").click();
		await expect(page).toHaveURL(/month=2027-02/);
		// The entry the first press added was taken back, not repeated.
		await page.goForward();
		await expect(page).toHaveURL(/month=2027-03/);
	});

	test("a key held on the year asks for two lists, not for one per key", async ({
		page,
	}) => {
		await openScreen(page, `${HOME}/atendimentos?month=2027-02`, "Atendimentos");
		const months: string[] = [];
		page.on("request", (request) => {
			const month = /2\d{3}-02/.exec(decodeURIComponent(request.url()));
			if (request.url().includes("/_serverFn/") && month) months.push(month[0]);
		});
		const year = page.getByRole("combobox", { name: "Ano" });
		await year.focus();
		for (let key = 0; key < 6; key += 1) {
			await page.keyboard.press("ArrowDown", { delay: 20 });
		}
		await expect(year).toHaveValue("2033");
		await expect(page).toHaveURL(/month=2033-02/);
		// The address changes a moment before the list is asked for.
		await expect.poll(() => [...new Set(months)]).toEqual(["2028-02", "2033-02"]);
	});

	test("a patient's tab steps back, and the focus is not lost @phone", async ({
		page,
	}) => {
		await openPatients(page, CLINIC.slug);
		await page.getByRole("link", { name: "Ágata Exemplo" }).click();
		await openPatientTab(page, "Financeiro");
		await expect(page).toHaveURL(/tab=financeiro/);
		await page.goBack();
		await expect(page).not.toHaveURL(/tab=/);
		await expect(
			page.getByRole("tab", { name: "Financeiro", selected: true }),
		).toHaveCount(0);
		expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe("BODY");
		await page.goBack();
		await expect(page.getByRole("heading", { name: "Pacientes" })).toBeVisible();
	});

	test("the year of the summary and the report's month step back", async ({ page }) => {
		await openScreen(page, `${HOME}/resumo`, "Resumo mensal");
		await page.getByRole("button", { name: "Ano anterior" }).click();
		const table = page.getByRole("table").first();
		await expect(table).toHaveAccessibleName("Resumo mensal de 2026");
		await page.goBack();
		await expect(table).toHaveAccessibleName("Resumo mensal de 2027");

		await openScreen(page, `${HOME}/relatorios/parceiro?month=2027-03`, /Relatório/);
		await monthButton(page, "Mês anterior").click();
		await expect(page).toHaveURL(/month=2027-02/);
		await page.goBack();
		await expectMonth(page, "Ir para o mês", "2027-03");
	});

	test("the tab of the settings is in the address, without a step of its own", async ({
		page,
	}) => {
		await openScreen(page, `${HOME}/configuracoes`, "Configurações");
		const before = await historyLength(page);
		await page.getByRole("tab", { name: "Plano de contas" }).click();
		await expect(page).toHaveURL(/configuracoes\?tab=/);
		expect(await historyLength(page)).toBe(before);
		await page.reload();
		await expect(
			page.getByRole("tab", { name: "Plano de contas", selected: true }),
		).toBeVisible();
		await page.getByRole("tab").first().click();
		await expect(page).toHaveURL(/configuracoes$/);
	});
});

test.describe("lists are found as they were left", () => {
	for (const { slug, path, title, rows } of [
		{
			slug: WORKSHOPS.appointments.slug,
			path: `/atendimentos?month=${LONG_MONTH}`,
			title: "Atendimentos",
			rows: LONG_APPOINTMENTS.length,
		},
		{
			slug: WORKSHOPS.receipts.slug,
			path: `/recebimentos?month=${LONG_MONTH}`,
			title: "Recebimentos",
			// And the line of "Por forma de pagamento".
			rows: LONG_APPOINTMENTS.length + 1,
		},
	]) {
		test(`${title}: rows and scroll position @phone`, async ({ page }) => {
			await openScreen(page, `/${slug}${path}`, title);
			await showMore(page);
			await expectSamePlaceAfterBack(page, rows);
		});
	}

	test("Pacientes: pages of the server, search and scroll position, the name nowhere kept @phone", async ({
		page,
	}) => {
		await openPatients(page, WORKSHOPS.patients.slug);
		await expect(patientLinks(page, WIDE_PATIENT.name)).toHaveCount(1);
		await searchPatients(page, PAGED_PATIENT_PREFIX);
		// The list before the search has 50 rows too: the first of them must go.
		await expect(patientLinks(page, WIDE_PATIENT.name)).toHaveCount(0);
		await expect(recordRows(page)).toHaveCount(50);
		await showMore(page);
		await expectSamePlaceAfterBack(page, PAGED_PATIENTS.length);
		await expect(page.getByLabel("Buscar paciente por nome")).toHaveValue(
			PAGED_PATIENT_PREFIX,
		);
		const kept = await page.evaluate(() =>
			JSON.stringify([
				window.location.href,
				window.history.state,
				{ ...window.sessionStorage },
				{ ...window.localStorage },
			]),
		);
		expect(decodeURIComponent(kept)).not.toMatch(/paginado/i);
	});

	test("Pacientes: “Mostrar inativos” is in the address and back finds it", async ({
		page,
	}) => {
		await openPatients(page, CLINIC.slug);
		await page.getByRole("switch", { name: "Mostrar inativos" }).click();
		await expect(page).toHaveURL(/inactive=true/);
		await page.getByRole("link", { name: "Paciente Inativo" }).click();
		await expect(page.getByRole("heading", { name: "Paciente Inativo" })).toBeVisible();
		await page.goBack();
		await expect(page.getByRole("switch", { name: "Mostrar inativos" })).toBeChecked();
		await expect(page.getByRole("link", { name: "Paciente Inativo" })).toBeVisible();
		await page.reload();
		await expect(page.getByRole("link", { name: "Paciente Inativo" })).toBeVisible();
	});

	test("Pacientes: “Mostrar inativos” on and off in a moment stays off", async ({
		page,
	}) => {
		await openPatients(page, CLINIC.slug);
		await slowDown(page, 200);
		const toggle = page.getByRole("switch", { name: "Mostrar inativos" });
		await toggle.click();
		await toggle.click();
		await page.waitForTimeout(1500);
		await expect(toggle).not.toBeChecked();
		await expect(page).not.toHaveURL(/inactive=/);
		await expect(page.getByRole("link", { name: "Paciente Inativo" })).toHaveCount(0);
		await page.unrouteAll({ behavior: "wait" });
	});

	test("Recebimentos: the payment method is in the address and back finds it", async ({
		page,
	}) => {
		await openScreen(page, `${HOME}/recebimentos?month=2027-03`, "Recebimentos");
		const method = page.getByRole("combobox", {
			name: "Filtrar por forma de pagamento",
		});
		await method.selectOption({ label: "Pix" });
		await expect(page).toHaveURL(/method=[\w-]+/);
		const rows = await recordRows(page).count();
		await page.getByRole("link", { name: "Pacientes", exact: true }).click();
		await expect(page.getByRole("heading", { name: "Pacientes" })).toBeVisible();
		await page.goBack();
		await expect(method.getByRole("option", { selected: true })).toHaveText("Pix");
		await expect(recordRows(page)).toHaveCount(rows);
	});

	test("Fluxo de caixa: the groups opened stay open", async ({ page }) => {
		const { group } = EXPENSE_CATEGORIES["Aluguel e condomínio"] ?? {};
		if (!group || !EXPENSE_GROUP_ORDER.includes(group)) throw new Error("No group.");
		await openScreen(page, `${HOME}/fluxo-de-caixa`, "Fluxo de caixa");
		const opener = page.getByRole("table").getByRole("button", { name: group });
		await opener.click();
		await expect(opener).toHaveAttribute("aria-expanded", "true");
		await page
			.getByRole("link", { name: /Aluguel/ })
			.first()
			.click();
		await expect(page.getByRole("heading", { name: "Despesas" })).toBeVisible();
		await page.goBack();
		await expect(opener).toHaveAttribute("aria-expanded", "true");
	});

	test("Em aberto: “Ver mais” brings the rest, and back finds it @phone", async ({
		page,
	}) => {
		const total = OPEN_APPOINTMENTS.length;
		expect(total).toBeGreaterThan(50);
		const path = `/${WORKSHOPS.longLists.slug}/atendimentos/em-aberto`;
		await openScreen(page, path, "Em aberto");
		await expect(page.getByText("Mostrando os 50 mais antigos.")).toBeVisible();
		await expect(recordRows(page)).toHaveCount(50);
		const before = await historyLength(page);
		await scrollTo(page, page.getByRole("link", { name: "Ver mais" }));
		await page.getByRole("link", { name: "Ver mais" }).click();
		await expect(recordRows(page)).toHaveCount(total);
		await expect(page.getByRole("link", { name: "Ver mais" })).toHaveCount(0);
		expect(await historyLength(page)).toBe(before);
		await expectSamePlaceAfterBack(page, total);
	});
});

/**
 * Scrolls to `target` and lets the browser announce it, as it has long done
 * when a person taps: Playwright scrolls and clicks within one frame.
 */
async function scrollTo(page: Page, target: Locator): Promise<void> {
	await target.scrollIntoViewIfNeeded();
	await page.evaluate(
		() =>
			new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
	);
}

/** The name typed in a list of the month, and the rows it leaves. */
test.describe("the search by name belongs to its month", () => {
	test("Atendimentos: back finds the name and the rows of each month @phone", async ({
		page,
		isPhone,
	}) => {
		const { slug } = WORKSHOPS.appointments;
		const field = page.getByLabel("Filtrar por paciente");
		await openScreen(page, `/${slug}/atendimentos?month=${LONG_MONTH}`, "Atendimentos");
		if (isPhone) await page.getByRole("button", { name: "Filtros" }).click();
		await field.fill("lista longa");
		await showMore(page);
		await expect(recordRows(page)).toHaveCount(LONG_APPOINTMENTS.length);
		// The arrows are at the top: a link of the page's end would not leave from here.
		await page.evaluate(() => window.scrollTo(0, 400));
		await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(400);
		await monthButton(page, "Próximo mês").dispatchEvent("click");
		await expect(page).toHaveURL(/month=2026-10/);
		await expect(field).toHaveValue("lista longa");
		await field.fill("comprido");
		await expect(recordRows(page)).toHaveCount(2);

		await page.goBack();
		await expect(recordRows(page)).toHaveCount(LONG_APPOINTMENTS.length);
		await expect(field).toHaveValue("lista longa");
		await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(400);
		if (isPhone) {
			await expect(page.getByRole("button", { name: /^Filtros/ })).toHaveAttribute(
				"aria-expanded",
				"true",
			);
		}
		await page.goForward();
		await expect(field).toHaveValue("comprido");
		await expect(recordRows(page)).toHaveCount(2);
	});

	test("Recebimentos: the same", async ({ page }) => {
		const { slug } = WORKSHOPS.receipts;
		const field = page.getByLabel("Filtrar por paciente ou pagador");
		await openScreen(page, `/${slug}/recebimentos?month=${LONG_MONTH}`, "Recebimentos");
		await monthButton(page, "Próximo mês").click();
		await expect(page).toHaveURL(/month=2026-10/);
		await field.fill("comprido");
		await page.goBack();
		await expectMonth(page, "Ir para o mês", LONG_MONTH);
		await expect(field).toHaveValue("");
		await page.goForward();
		await expect(field).toHaveValue("comprido");
	});

	test("Fluxo de caixa: the groups opened are of their year", async ({ page }) => {
		await openScreen(page, `${HOME}/fluxo-de-caixa`, "Fluxo de caixa");
		const receipts = page
			.getByRole("table")
			.getByRole("button", { name: "Recebimentos" });
		await receipts.click();
		await expect(receipts).toHaveAttribute("aria-expanded", "true");
		await page.getByRole("button", { name: "Ano anterior" }).click();
		await expect(page.getByRole("table")).toHaveAccessibleName(/2026/);
		await receipts.click();
		await expect(receipts).toHaveAttribute("aria-expanded", "false");
		await page.goBack();
		await expect(page.getByRole("table")).toHaveAccessibleName(/2027/);
		await expect(receipts).toHaveAttribute("aria-expanded", "true");
	});
});

test.describe("the link above the title", () => {
	test("goes back to the list it came from, search and all @phone", async ({
		page,
	}) => {
		await openPatients(page, WORKSHOPS.patients.slug);
		await searchPatients(page, PAGED_PATIENT_PREFIX);
		await expect(patientLinks(page, WIDE_PATIENT.name)).toHaveCount(0);
		await showMore(page);
		await expect(recordRows(page)).toHaveCount(PAGED_PATIENTS.length);
		const link = patientLinks(page, PAGED_PATIENTS.at(-3) ?? "");
		await scrollTo(page, link);
		const left = await page.evaluate(() => window.scrollY);
		await link.click();
		// The tabs are of the same screen: they are stepped over.
		await openPatientTab(page, "Financeiro");
		await expect(page).toHaveURL(/tab=financeiro/);
		await page.getByRole("main").getByRole("link", { name: "Pacientes" }).click();
		await expect(recordRows(page)).toHaveCount(PAGED_PATIENTS.length);
		await expect(page.getByLabel("Buscar paciente por nome")).toHaveValue(
			PAGED_PATIENT_PREFIX,
		);
		await expect
			.poll(async () => Math.abs((await page.evaluate(() => window.scrollY)) - left))
			.toBeLessThanOrEqual(2);
	});

	test("is a plain link from anywhere else, and in a new tab", async ({
		page,
		context,
	}) => {
		await openScreen(
			page,
			`${HOME}/atendimentos?month=2027-03&status=paid`,
			"Atendimentos",
		);
		await recordRows(page).getByRole("link").first().click();
		const link = page.getByRole("main").getByRole("link", { name: "Atendimentos" });
		await expect(link).toHaveAttribute("href", /atendimentos\?month=2027-03$/);
		const opened = context.waitForEvent("page");
		await link.click({ modifiers: ["ControlOrMeta"] });
		const tab = await opened;
		await expect(tab).toHaveURL(/atendimentos\?month=2027-03$/);
		await tab.close();
		// Reloaded, the app no longer knows what comes before.
		await page.reload();
		await link.click();
		await expect(page).toHaveURL(/atendimentos\?month=2027-03$/);
	});

	test("does not go to a year other than the one it says", async ({ page }) => {
		await openScreen(page, `${HOME}/resumo?year=2027`, "Resumo mensal");
		await page
			.getByRole("main")
			.getByRole("link", { name: /fevereiro/i })
			.first()
			.click();
		await expect(page).toHaveURL(/resumo\/2027-02/);
		const year = page.getByRole("combobox", { name: "Ano" });
		await year.selectOption("2026");
		await expect(page).toHaveURL(/resumo\/2026-02/);
		await page.getByRole("link", { name: "Resumo mensal de 2026" }).click();
		await expect(page.getByRole("table").first()).toHaveAccessibleName(/2026/);
	});
});

test.describe("a form asked for in the address", () => {
	for (const { path, field } of [
		{ path: "/pacientes", field: "Nome" },
		{ path: "/despesas", field: "Descrição" },
	]) {
		for (const way of ["Cancelar", "Descartar"]) {
			test(`${path}: “${way}” asks nothing more and leaves nothing loading`, async ({
				page,
			}) => {
				const asked: string[] = [];
				page.on("dialog", async (question) => {
					asked.push(question.message());
					await question.dismiss();
				});
				await page.goto(`${HOME}${path}?new=true`);
				const form = page.getByRole("dialog");
				await form.getByLabel(field, { exact: true }).fill("Teste");
				if (way === "Descartar")
					await form.getByRole("button", { name: "Fechar" }).click();
				await form.getByRole("button", { name: way }).click();
				await expect(form).toBeHidden();
				await expect(page).not.toHaveURL(/new=/);
				await expect(page.getByRole("main")).not.toHaveAttribute("aria-busy", "true");
				expect(asked).toEqual([]);

				// The next opening is guarded again: "back" asks, and refused changes nothing.
				const name = path === "/pacientes" ? "Novo paciente" : "Nova despesa";
				await page.getByRole("link", { name: "Retornos" }).first().click();
				await expect(page.getByRole("heading", { name: "Retornos" })).toBeVisible();
				await page.goBack();
				await page.getByRole("button", { name }).click();
				await form.getByLabel(field, { exact: true }).fill("Teste");
				// Not `page.goBack`, which waits for a page that does not come.
				await page.evaluate(() => window.history.back());
				await expect.poll(() => asked.length).toBe(1);
				await expect(form.getByLabel(field, { exact: true })).toHaveValue("Teste");
				await expect(page.locator("main")).not.toHaveAttribute("aria-busy", "true");
			});
		}
	}
});

/** Opens a record near the end of the list and comes back: same rows, same place. */
async function expectSamePlaceAfterBack(page: Page, total: number): Promise<void> {
	await expect(recordRows(page)).toHaveCount(total);
	const link = recordRows(page)
		.nth(total - 4)
		.getByRole("link")
		.first();
	await scrollTo(page, link);
	const left = await page.evaluate(() => window.scrollY);
	expect(left).toBeGreaterThan(300);
	await link.click();
	await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
	await expect(recordRows(page)).not.toHaveCount(total);
	await page.goBack();
	await expect(recordRows(page)).toHaveCount(total);
	await expect
		.poll(async () => Math.abs((await page.evaluate(() => window.scrollY)) - left))
		.toBeLessThanOrEqual(2);
}

test.describe("loading", () => {
	test("a slow month says so, after a moment, and moves nothing @phone", async ({
		page,
	}) => {
		await openScreen(page, `${HOME}/atendimentos?month=2027-02`, "Atendimentos");
		await slowDown(page, 1500);
		const main = page.getByRole("main");
		const place = await main.boundingBox();
		await monthButton(page, "Próximo mês").click();
		// The control says the new month at once, and the screen that it is not there yet.
		await expectMonth(page, "Ir para o mês", "2027-03");
		await expect(main).toHaveAttribute("aria-busy", "true");
		await expect.poll(() => barOpacity(page)).toBe("1");
		expect(await main.boundingBox()).toEqual(place);
		await expect(page).toHaveURL(/month=2027-03/);
		await expect(main).not.toHaveAttribute("aria-busy", "true");
		expect(await barOpacity(page)).not.toBe("1");
		await page.unrouteAll({ behavior: "wait" });
	});

	test("a slow search of patients says so too", async ({ page }) => {
		await openPatients(page, CLINIC.slug);
		await slowDown(page, 1500);
		const main = page.getByRole("main");
		await searchPatients(page, "agata");
		await expect(main).toHaveAttribute("aria-busy", "true");
		await expect.poll(() => barOpacity(page)).toBe("1");
		await expect(recordRows(page)).toHaveCount(1);
		await expect(main).not.toHaveAttribute("aria-busy", "true");
		await page.unrouteAll({ behavior: "wait" });
	});

	test("with reduced motion the bar comes and stands still", async ({ page }) => {
		await page.emulateMedia({ reducedMotion: "reduce" });
		await openScreen(page, `${HOME}/atendimentos?month=2027-02`, "Atendimentos");
		await slowDown(page, 1500);
		await monthButton(page, "Próximo mês").click();
		await expect.poll(() => barOpacity(page)).toBe("1");
		const moving = await page.evaluate(
			() => getComputedStyle(document.body, "::before").animationIterationCount,
		);
		expect(moving).not.toContain("infinite");
		await page.unrouteAll({ behavior: "wait" });
	});
});

/** How visible the loading bar is; "" while there is none. */
function barOpacity(page: Page): Promise<string> {
	return page.evaluate(() => {
		const bar = getComputedStyle(document.body, "::before");
		return bar.content === "none" ? "" : bar.opacity;
	});
}
