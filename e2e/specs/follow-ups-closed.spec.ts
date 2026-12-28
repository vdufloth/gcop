import type { Page, Request } from "@playwright/test";
import { expect, test } from "../support/fixtures.ts";
import {
	CLOSED_FOLLOW_UPS,
	CLOSED_PATIENT,
	OLDEST_CLOSED_PATIENT,
} from "../support/follow-up-data.ts";
import {
	followUpDialog,
	followUpRows,
	openFollowUps,
	planFollowUp,
	rowsOf,
	showTab,
	tabOf,
} from "../support/follow-up-screen.ts";
import { registerPatient } from "../support/patient-screen.ts";
import { openScreen, scrollTo, showMore, uniqueName } from "../support/screen.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * The closed follow-ups, which come a page at a time, and the search by name
 * over all the tabs. "oficina-listas" is only read; what changes is a patient
 * of the test's own in "oficina-retornos".
 */

const LONG = WORKSHOPS.longLists.slug;
const OWN = WORKSHOPS.followUps.slug;
const TOTAL = CLOSED_FOLLOW_UPS.dated + CLOSED_FOLLOW_UPS.undated;

const nameField = (page: Page) => page.getByLabel("Filtrar por paciente");

async function openClosed(page: Page): Promise<void> {
	await openFollowUps(page, LONG);
	await showTab(page, "Concluídos");
}

async function showAll(page: Page): Promise<void> {
	await expect(followUpRows(page)).toHaveCount(50);
	await showMore(page);
	await expect(followUpRows(page)).toHaveCount(100);
	await showMore(page);
	await expect(followUpRows(page)).toHaveCount(TOTAL);
}

test("“Mostrar mais” goes through all of them, the undated ones last and without a made-up day @phone", async ({
	page,
}) => {
	await openClosed(page);
	await expect(tabOf(page, "Concluídos")).toHaveText(new RegExp(`${TOTAL}$`));
	await expect(page.getByText(`Mostrando 50 de ${TOTAL} retornos.`)).toBeVisible();
	await showAll(page);
	await expect(page.getByRole("button", { name: "Mostrar mais" })).toHaveCount(0);

	const texts = await followUpRows(page).allInnerTexts();
	const days = texts.map(
		(text) => /(?:Compareceu|Desistiu) em (\d\d)\/02\/2027/.exec(text)?.[1] ?? "",
	);
	const dated = days.slice(0, CLOSED_FOLLOW_UPS.dated);
	expect(dated).not.toContain("");
	expect(dated).toEqual([...dated].sort().reverse());
	expect(new Set(days.slice(CLOSED_FOLLOW_UPS.dated))).toEqual(new Set([""]));
	await expect(followUpRows(page).last()).toContainText("Previsto para 05/01/2027");
});

test("the name finds one not loaded yet, counts in every tab and stays out of the address @phone", async ({
	page,
}) => {
	const urls: string[] = [];
	page.on("request", (request: Request) => urls.push(request.url()));
	await openClosed(page);
	await expect(rowsOf(page, OLDEST_CLOSED_PATIENT)).toHaveCount(0);
	await nameField(page).fill("ERICA retorno");
	await expect(rowsOf(page, OLDEST_CLOSED_PATIENT)).toHaveCount(1);
	await expect(followUpRows(page)).toHaveCount(1);
	await expect(tabOf(page, "Concluídos")).toHaveText(/Concluídos\s*1$/);
	await expect(page.getByRole("button", { name: "Mostrar mais" })).toHaveCount(0);

	// Another tab goes on with the name, and so does this one after it.
	await showTab(page, "Atrasados");
	await expect(page).not.toHaveURL(/tab=/);
	await expect(page.getByText("Nenhum retorno com esse nome nesta aba.")).toBeVisible();
	await showTab(page, "Concluídos");
	await expect(page).toHaveURL(/tab=concluidos/);
	await expect(followUpRows(page)).toHaveCount(1);

	const kept = await page.evaluate(() =>
		JSON.stringify([window.history.state, { ...sessionStorage }, { ...localStorage }]),
	);
	for (const text of [page.url(), kept, ...urls]) {
		expect(decodeURIComponent(text)).not.toMatch(/erica/i);
	}

	await nameField(page).fill("");
	await expect(followUpRows(page)).toHaveCount(50);
	await expect(tabOf(page, "Concluídos")).toHaveText(new RegExp(`${TOTAL}$`));
});

test("back finds the name and the pages that were loaded @phone", async ({ page }) => {
	await openClosed(page);
	await nameField(page).fill("muitos");
	await expect(tabOf(page, "Concluídos")).toHaveText(new RegExp(`${TOTAL - 1}$`));
	await showMore(page);
	await expect(followUpRows(page)).toHaveCount(100);
	const row = followUpRows(page).nth(80);
	await scrollTo(page, row);
	await row.getByRole("link", { name: CLOSED_PATIENT }).click();
	await expect(
		page.getByRole("heading", { name: CLOSED_PATIENT, level: 1 }),
	).toBeVisible();
	await page.goBack();
	await expect(page.getByRole("heading", { name: "Retornos", level: 1 })).toBeVisible();
	await expect(nameField(page)).toHaveValue("muitos");
	expect(await followUpRows(page).count()).toBeGreaterThanOrEqual(100);
	await expect(row).toBeInViewport();
});

test("a search that fails says so and can be tried again", async ({
	page,
	expectProblem,
}) => {
	expectProblem(/request failed: POST/);
	await openClosed(page);
	await page.route("**/_serverFn/**", (route) =>
		route.request().method() === "POST" ? route.abort("failed") : route.continue(),
	);
	await nameField(page).fill("érica");
	const failure = page
		.getByRole("alert")
		.filter({ hasText: "Não foi possível buscar" });
	await expect(failure).toBeVisible();
	// Nothing says there is none: nobody knows yet.
	await expect(page.getByText("Nenhum retorno com esse nome")).toHaveCount(0);
	await page.unroute("**/_serverFn/**");
	await page.getByRole("button", { name: "Tentar de novo" }).click();
	await expect(rowsOf(page, OLDEST_CLOSED_PATIENT)).toHaveCount(1);
	await expect(failure).toHaveCount(0);
});

test("a change under a search keeps the search, and “Desfazer” takes the day away", async ({
	page,
}, testInfo) => {
	const name = uniqueName(testInfo, "Paciente Encerrado");
	await registerPatient(page, OWN, { name });
	await planFollowUp(page, { dueDate: "2027-03-20" });
	await openFollowUps(page, OWN);
	await nameField(page).fill(name);
	await showTab(page, "Próximos");
	await rowsOf(page, name).getByRole("button", { name: "Desistiu" }).click();
	await expect(tabOf(page, "Próximos")).toHaveText(/0$/);
	await expect(tabOf(page, "Concluídos")).toHaveText(/Concluídos\s*1$/);
	await showTab(page, "Concluídos");
	await expect(rowsOf(page, name)).toContainText("Desistiu em 15/03/2027");
	// In the grey of the notes, not in the green of who came.
	const grey = await page
		.getByText("Compareceu ou desistiu.")
		.evaluate((node) => getComputedStyle(node).color);
	await expect(rowsOf(page, name).getByText("Desistiu em 15/03/2027")).toHaveCSS(
		"color",
		grey,
	);

	await page.getByRole("button", { name: "Desfazer" }).click();
	await expect(rowsOf(page, name)).toHaveCount(0);
	await expect(nameField(page)).toHaveValue(name);
	await expect(tabOf(page, "Concluídos")).toHaveText(/Concluídos\s*0$/);
	await showTab(page, "Próximos");
	await expect(rowsOf(page, name)).toContainText(
		"Previsto para 20/03/2027 · em 5 dias",
	);
});

test("the patient's page and history say the day it was closed", async ({
	page,
}, testInfo) => {
	const name = uniqueName(testInfo, "Paciente Encerrado");
	await registerPatient(page, OWN, { name });
	await planFollowUp(page, { dueDate: "2027-03-20" });
	await page.getByRole("button", { name: "Desistiu" }).click();
	await expect(page.getByText("Retorno marcado como “Desistiu”.")).toBeVisible();
	await page.getByRole("tab", { name: /^Financeiro/ }).click();
	await expect(page.getByText("Desistiu em 15/03/2027")).toBeVisible();
	await page.getByRole("tab", { name: "Histórico" }).click();
	const history = page.getByRole("list", { name: "Histórico" }).getByRole("listitem");
	await expect(history).toHaveCount(1);
	await expect(history).toContainText("15/03/2027");
	await expect(history).not.toContainText("Encerrado antes da data prevista.");
});

test.describe("“Compareceu” on “Próximos atendimentos”", () => {
	test("is on today's follow-ups only, never on the home, and offers the next one @phone", async ({
		page,
	}, testInfo) => {
		const today = uniqueName(testInfo, "Paciente De Hoje");
		const later = uniqueName(testInfo, "Paciente De Amanhã");
		for (const [name, dueDate] of [
			[today, "2027-03-15"],
			[later, "2027-03-16"],
		] as const) {
			await registerPatient(page, OWN, { name });
			await planFollowUp(page, { dueDate });
		}
		await openScreen(page, `/${OWN}`, "Início");
		await expect(page.getByRole("button", { name: /^Compareceu/ })).toHaveCount(0);

		await openScreen(page, `/${OWN}/atendimentos/proximos`, "Próximos atendimentos");
		const rowOf = (name: string) =>
			page.getByRole("listitem").filter({ has: page.getByText(name, { exact: true }) });
		await expect(rowOf(later)).toHaveCount(1);
		await expect(rowOf(later).getByRole("button")).toHaveCount(0);
		await rowOf(today)
			.getByRole("button", { name: `Compareceu: retorno de ${today}` })
			.click();
		const offer = followUpDialog(page, "Agendar o próximo retorno?");
		await offer.getByRole("button", { name: "Agora não" }).click();
		await expect(offer).toBeHidden();
		await expect(rowOf(today)).toHaveCount(0);

		await page.getByRole("button", { name: "Desfazer" }).click();
		await expect(rowOf(today)).toHaveCount(1);
		await expect(rowOf(today)).toBeFocused();
	});

	test("is there for a follow-up of today with an appointment of today", async ({
		page,
	}, testInfo) => {
		const name = uniqueName(testInfo, "Paciente De Hoje");
		await registerPatient(page, OWN, { name });
		await planFollowUp(page, { dueDate: "2027-03-15" });
		await page.getByRole("link", { name: "Novo atendimento" }).first().click();
		await expect(page.getByLabel("Data", { exact: true })).toHaveValue("2027-03-15");
		await page.getByLabel("Valor", { exact: true }).fill("10000");
		await page.getByRole("button", { name: "Salvar" }).click();
		await expect(page.getByRole("heading", { name: "Previsto" })).toBeVisible();

		await openScreen(page, `/${OWN}/atendimentos/proximos`, "Próximos atendimentos");
		const button = page.getByRole("button", {
			name: `Compareceu: retorno de ${name}`,
		});
		await button.click();
		await page
			.getByRole("dialog", { name: "Agendar o próximo retorno?" })
			.getByRole("button", { name: "Agora não" })
			.click();
		await expect(button).toHaveCount(0);
	});
});

test("two quick changes of tab and a dialog changed right after: nothing is asked or lost", async ({
	page,
}, testInfo) => {
	const name = uniqueName(testInfo, "Paciente Apressado");
	await registerPatient(page, OWN, { name });
	await planFollowUp(page, { dueDate: "2027-05-20" });
	await openFollowUps(page, OWN);
	// Slow enough for the screen to load behind the dialog.
	await page.route("**/_serverFn/**", async (route) => {
		await new Promise((resolve) => setTimeout(resolve, 1200));
		await route.continue();
	});
	await tabOf(page, "Próximos").click();
	await tabOf(page, "Mais adiante").click();
	await page.getByRole("button", { name: `Editar retorno de ${name}` }).click();
	const dialog = followUpDialog(page, "Editar retorno");
	await dialog.getByLabel("Observações").fill("Digitado com pressa");
	await expect(page).toHaveURL(/tab=mais-adiante/);
	await page.unrouteAll({ behavior: "wait" });
	await expect(page.locator("main")).not.toHaveAttribute("aria-busy", "true");
	await expect(page.getByText(/Descartar/)).toHaveCount(0);
	await expect(dialog.getByLabel("Observações")).toHaveValue("Digitado com pressa");
	await dialog.getByRole("button", { name: "Salvar" }).click();
	await expect(dialog).toBeHidden();
	await expect(tabOf(page, "Mais adiante")).toHaveAttribute("aria-selected", "true");
	await expect(rowsOf(page, name)).toContainText("Digitado com pressa");
});

test("the buttons of a follow-up are in even rows, with editing in the corner @phone-only", async ({
	page,
}) => {
	for (const width of [360, 390]) {
		await page.setViewportSize({ width, height: 844 });
		await openFollowUps(page, "exemplo");
		// One without WhatsApp and one with it, both still to be scheduled.
		for (const [index, count] of [
			[0, 3],
			[1, 4],
		] as const) {
			const row = followUpRows(page).nth(index);
			const quick = row
				.getByRole("button", { name: /^(Agendado|Compareceu|Desistiu)$/ })
				.or(row.getByRole("link", { name: "WhatsApp" }));
			await expect(quick).toHaveCount(count);
			const boxes = await quick.evaluateAll((nodes) =>
				nodes.map((node) => node.getBoundingClientRect().toJSON()),
			);
			const edges = await row.evaluate((node) => {
				const { left, right } = node.getBoundingClientRect();
				return { left: left + 16, right: right - 16 };
			});
			// Each line of buttons goes from one side of the row to the other.
			for (const top of new Set(boxes.map((box) => box.top))) {
				const line = boxes.filter((box) => box.top === top);
				const left = Math.min(...line.map((box) => box.left));
				const right = Math.max(...line.map((box) => box.right));
				expect(Math.abs(left - edges.left), `${width}`).toBeLessThanOrEqual(2);
				expect(Math.abs(right - edges.right), `${width}`).toBeLessThanOrEqual(2);
			}
			const edit = await row.getByRole("button", { name: /^Editar/ }).boundingBox();
			expect((edit?.y ?? 0) + (edit?.height ?? 0)).toBeLessThanOrEqual(boxes[0]?.top);
		}
	}
});
