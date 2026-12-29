import type { Locator, Page } from "@playwright/test";
import { CLINIC, CURRENT_MONTH, PARTNERS } from "../model/dataset.ts";
import { axeViolations } from "../support/axe.ts";
import { expect, test } from "../support/fixtures.ts";
import { accountMenu, askToSignOut, recordRows } from "../support/screen.ts";
import { SIGNED_OUT } from "../support/sessions.ts";
import { BRAND_CLINICS, DEFAULT_THEME, THEMES } from "../support/theme-clinics.ts";

/*
 * Keyboard and screen reader use: an automatic check (axe) of every screen at
 * phone and desktop widths, and the behaviours axe cannot see: where focus
 * goes when a dialog closes, the skip link, the patient picker's arrows and
 * the appointment preview read out. Read-only, on "exemplo" (and, for the login of
 * each theme, on the brand clinics).
 */

const HOME = `/${CLINIC.slug}`;

/** Opens a screen, waits for its first heading and checks it. */
/** The app has taken over the page (no `aria-busy`) and the screen shows its title. */
async function screenReady(page: Page): Promise<void> {
	await expect(page.locator("body:not([aria-busy])")).toHaveCount(1);
	await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
}

/**
 * Opens a screen and checks it. With `theme`, the screen is first drawn in
 * that theme: "exemplo" stays read-only (its own theme is the default), so
 * the test switches the page's `data-theme`, the attribute the server sets
 * from the clinic's choice; the same CSS variables then apply (clinic-theme.spec.ts
 * checks that the server sets it).
 */
async function expectAccessible(
	page: Page,
	path: string,
	theme?: string,
): Promise<void> {
	await page.goto(path);
	await screenReady(page);
	if (theme !== undefined) {
		await page.evaluate((id) => {
			document.documentElement.dataset.theme = id;
		}, theme);
		await page.evaluate(() => document.fonts.ready);
	}
	expect(await axeViolations(page), `${path} ${theme ?? ""}`).toEqual([]);
}

/** The addresses of one appointment with receipts and of one patient, read from the lists. */
async function detailPaths(
	page: Page,
): Promise<{ appointment: string; patient: string }> {
	await page.goto(`${HOME}/atendimentos?month=${CURRENT_MONTH}`);
	const appointmentLink = recordRows(page)
		.filter({ hasText: /Pago|Parcial/ })
		.getByRole("link")
		.first();
	const appointment = (await appointmentLink.getAttribute("href")) ?? "";
	await page.goto(`${HOME}/pacientes`);
	const patient =
		(await page.getByRole("link", { name: "Ágata Exemplo" }).getAttribute("href")) ??
		"";
	expect(appointment).toMatch(/\/atendimentos\/./);
	expect(patient).toMatch(/\/pacientes\/./);
	return { appointment: new URL(appointment, page.url()).pathname, patient };
}

test.describe("axe", () => {
	test("every clinic screen @phone", async ({ page }) => {
		test.setTimeout(90_000);
		const { appointment, patient } = await detailPaths(page);
		const partner = PARTNERS[0].name;
		await page.goto(`${HOME}/relatorios/parceiro?month=${CURRENT_MONTH}`);
		const report =
			(await page
				.getByRole("main")
				.getByRole("link", { name: new RegExp(`^Ver relatório de ${partner}`) })
				.getAttribute("href")) ?? "";
		for (const path of [
			HOME,
			`${HOME}/atendimentos`,
			`${HOME}/atendimentos/em-aberto`,
			`${HOME}/atendimentos/proximos`,
			`${HOME}/atendimentos/novo`,
			appointment,
			`${appointment}/editar`,
			`${HOME}/recebimentos`,
			`${HOME}/notas-fiscais`,
			`${HOME}/pacientes`,
			patient,
			`${patient}?tab=ficha`,
			`${patient}?tab=odontograma`,
			`${patient}?tab=historico`,
			`${patient}?tab=financeiro`,
			`${patient}/editar`,
			`${HOME}/retornos`,
			`${HOME}/configuracoes?tab=payers`,
			`${HOME}/relatorios/parceiro?month=${CURRENT_MONTH}`,
			report,
			`${HOME}/despesas`,
			`${HOME}/despesas?month=2027-02`,
			`${HOME}/fluxo-de-caixa`,
			`${HOME}/fluxo-de-caixa?month=2027-04&view=all`,
			`${HOME}/resumo?year=2029`,
			`${HOME}/resumo`,
			`${HOME}/resumo/${CURRENT_MONTH}`,
			`${HOME}/configuracoes`,
			`${HOME}/conta`,
		]) {
			await expectAccessible(page, path);
		}
	});

	test("every settings tab @phone", async ({ page }) => {
		await page.goto(`${HOME}/configuracoes`);
		await screenReady(page);
		const tabs = page.getByRole("tablist").getByRole("tab");
		const names = await tabs.allTextContents();
		expect(names.length).toBeGreaterThan(1);
		for (const name of names) {
			await page.getByRole("tab", { name }).click();
			await expect(page.getByRole("tab", { name })).toHaveAttribute(
				"aria-selected",
				"true",
			);
			expect(await axeViolations(page), name).toEqual([]);
		}
	});

	test("an inactive tab under the finger keeps a readable colour @phone-only", async ({
		page,
	}) => {
		await page.goto(`${HOME}/configuracoes`);
		await screenReady(page);
		const tab = page.getByRole("tab", { selected: false }).first();
		await tab.hover();
		expect(await tab.evaluate((node) => node.matches(":hover"))).toBe(true);
		expect(await axeViolations(page)).toEqual([]);
	});

	test("open dialogs, the 'Mais' sheet and the not-found page @phone", async ({
		page,
		isPhone,
		expectProblem,
	}) => {
		await page.goto(`${HOME}/pacientes`);
		await screenReady(page);
		await page.getByRole("button", { name: "Novo paciente" }).click();
		await expect(page.getByRole("dialog", { name: "Novo paciente" })).toBeVisible();
		expect(await axeViolations(page), "Novo paciente").toEqual([]);
		await page.keyboard.press("Escape");

		await page.goto(`${HOME}/recebimentos`);
		await screenReady(page);
		await page.getByRole("button", { name: "Registrar recebimento" }).click();
		await page.getByRole("button", { name: "Outra receita", exact: true }).click();
		await expect(page.getByLabel("Pagador", { exact: true })).toBeVisible();
		expect(await axeViolations(page), "Outra receita").toEqual([]);
		await page.keyboard.press("Escape");
		await page
			.getByRole("button", { name: /^Recebi / })
			.first()
			.click();
		await expect(page.getByRole("dialog", { name: /^Recebido de/ })).toBeVisible();
		expect(await axeViolations(page), "Recebi").toEqual([]);
		await page.keyboard.press("Escape");

		await page.goto(`${HOME}/relatorios/parceiro?month=2027-02`);
		await screenReady(page);
		const change = page.getByRole("button", { name: /^Alterar pagamento/ });
		await change.first().click();
		await expect(page.getByRole("dialog", { name: "Alterar pagamento" })).toBeVisible();
		expect(await axeViolations(page), "Alterar pagamento").toEqual([]);
		await page.keyboard.press("Escape");

		await accountMenu(page).click();
		await expect(page.getByRole("menuitem", { name: "Minha conta" })).toBeVisible();
		expect(await axeViolations(page, "[role=menu]"), "account menu").toEqual([]);
		await page.keyboard.press("Escape");
		await askToSignOut(page);
		expect(await axeViolations(page), "Sair da conta?").toEqual([]);
		await page.keyboard.press("Escape");

		if (isPhone) {
			await mainMenu(page).getByRole("button", { name: /^Mais/ }).click();
			await expect(page.getByRole("dialog", { name: "Mais" })).toBeVisible();
			expect(await axeViolations(page), "Mais").toEqual([]);
			await page.keyboard.press("Escape");
			await expect(page.getByRole("dialog")).toHaveCount(0);
			await mainMenu(page).getByRole("button", { name: "Registrar" }).click();
			await expect(page.getByRole("dialog", { name: "Registrar" })).toBeVisible();
			expect(await axeViolations(page), "Registrar").toEqual([]);
			await page.keyboard.press("Escape");
		}

		expectProblem(/HTTP 404: GET .*\/nao-existe$/);
		await page.goto(`${HOME}/nao-existe`);
		await screenReady(page);
		expect(await axeViolations(page), "not found").toEqual([]);
	});

	test.describe("signed out", () => {
		test.use({ storageState: SIGNED_OUT });

		test("the login page, neutral and in each clinic's theme @phone", async ({
			page,
		}) => {
			await expectAccessible(page, "/login");
			await expect(page.locator("html")).toHaveAttribute("data-theme", DEFAULT_THEME);
			for (const clinic of BRAND_CLINICS) {
				await expectAccessible(page, `/login?redirect=/${clinic.slug}`);
				await expect(page.locator("html")).toHaveAttribute("data-theme", clinic.theme);
			}
		});
	});
});

/**
 * Every theme on the screens with the most colour: lists with status badges
 * and urgencies, a record, a form, the settings with the theme previews,
 * tables. The default theme goes through every screen above.
 */
test.describe("axe in every theme", () => {
	for (const theme of THEMES.filter((candidate) => candidate.id !== DEFAULT_THEME)) {
		test(`the main screens in ${theme.label} @phone`, async ({ page }) => {
			test.setTimeout(90_000);
			const { appointment, patient } = await detailPaths(page);
			for (const path of [
				HOME,
				`${HOME}/atendimentos`,
				`${HOME}/atendimentos/proximos`,
				`${HOME}/atendimentos/novo`,
				appointment,
				patient,
				`${HOME}/retornos`,
				`${HOME}/relatorios/parceiro?month=${CURRENT_MONTH}`,
				`${HOME}/relatorios/parceiro?month=2027-02`,
				`${HOME}/resumo`,
				`${HOME}/fluxo-de-caixa`,
				`${HOME}/configuracoes`,
			]) {
				await expectAccessible(page, path, theme.id);
			}
		});
	}
});

function mainMenu(page: Page): Locator {
	return page.getByRole("navigation", { name: "Navegação principal" });
}

test.describe("landmarks and skip link", () => {
	test("one main area, a named menu and a skip link to the content @phone", async ({
		page,
	}) => {
		await page.goto(`${HOME}/atendimentos`);
		await expect(page.getByRole("main")).toHaveCount(1);
		await expect(mainMenu(page)).toBeVisible();

		const skip = page.getByRole("link", { name: "Pular para o conteúdo" });
		await page.keyboard.press("Tab");
		await expect(skip).toBeFocused();
		await expect(skip).toBeInViewport();
		await page.keyboard.press("Enter");
		await expect(page.getByRole("main")).toBeFocused();
		// The address does not take the hash (the router would load the page again).
		expect(new URL(page.url()).hash).toBe("");
		// The next Tab is inside the content, past the header and the menu.
		await page.keyboard.press("Tab");
		const inMain = await page.evaluate(
			() => document.querySelector("main")?.contains(document.activeElement) ?? false,
		);
		expect(inMain).toBe(true);
	});
});

test.describe("focus after a dialog", () => {
	test("Escape on 'Sair da conta?' gives focus back to the account menu @phone", async ({
		page,
	}) => {
		await page.goto(HOME);
		await askToSignOut(page);
		await page.keyboard.press("Escape");
		await expect(page.getByRole("dialog")).toHaveCount(0);
		await expect(accountMenu(page)).toBeFocused();
	});

	test("Cancelar and the X give focus back to the button that opened the form", async ({
		page,
	}) => {
		await page.goto(`${HOME}/pacientes`);
		const opener = page.getByRole("button", { name: "Novo paciente" });
		await opener.click();
		const dialog = page.getByRole("dialog", { name: "Novo paciente" });
		await dialog.getByRole("button", { name: "Cancelar" }).click();
		await expect(dialog).toBeHidden();
		await expect(opener).toBeFocused();

		await opener.click();
		await dialog.getByRole("button", { name: "Fechar" }).click();
		await expect(dialog).toBeHidden();
		await expect(opener).toBeFocused();
	});

	test("a notice has one 'Fechar', no empty description, and gives focus back", async ({
		page,
	}) => {
		const { appointment } = await detailPaths(page);
		await page.goto(appointment);
		const remove = page.getByRole("button", { name: "Excluir", exact: true });
		await remove.click();
		const notice = page.getByRole("dialog", { name: /não pode ser excluído/ });
		await expect(notice).toBeVisible();
		await expect(notice.getByRole("button", { name: "Fechar" })).toHaveCount(1);
		// Nothing to fill: it opens on its safe action.
		await expect(notice.getByRole("button", { name: "Fechar" })).toBeFocused();
		// The description is the reason; a dialog without one has no aria-describedby.
		await expect(notice).toHaveAccessibleDescription(/.+/);
		await notice.getByRole("button", { name: "Fechar" }).click();
		await expect(notice).toBeHidden();
		await expect(remove).toBeFocused();

		const asking = await askToSignOut(page);
		await expect(asking).toHaveAccessibleDescription(/entre de novo/);
		await expect(asking.getByRole("button", { name: "Cancelar" })).toBeFocused();
		await page.keyboard.press("Escape");
	});

	test("the sheets of the bottom bar give focus back to their buttons @phone-only", async ({
		page,
	}) => {
		await page.goto(HOME);
		for (const name of ["Mais", "Registrar"]) {
			const opener = mainMenu(page).getByRole("button", {
				name: new RegExp(`^${name}`),
			});
			await opener.click();
			await expect(page.getByRole("dialog", { name })).toBeVisible();
			await page.keyboard.press("Escape");
			await expect(page.getByRole("dialog")).toHaveCount(0);
			await expect(opener).toBeFocused();
		}
	});
});

test.describe("where focus starts", () => {
	test("a form dialog opens in its first field", async ({ page }) => {
		await page.goto(`${HOME}/pacientes`);
		await page.getByRole("button", { name: "Novo paciente" }).click();
		const dialog = page.getByRole("dialog", { name: "Novo paciente" });
		await expect(dialog.getByLabel("Nome", { exact: true })).toBeFocused();
	});

	test("on a touch screen a form dialog opens on itself, without the keyboard @phone-only", async ({
		page,
	}) => {
		await page.goto(`${HOME}/pacientes`);
		await page.getByRole("button", { name: "Novo paciente" }).click();
		await expect(page.getByRole("dialog", { name: "Novo paciente" })).toBeFocused();
	});

	test("moving to another screen puts focus on its title; the month arrows do not @phone", async ({
		page,
		isPhone,
	}) => {
		await page.goto(`${HOME}/atendimentos`);
		await screenReady(page);
		if (isPhone) {
			await mainMenu(page).getByRole("button", { name: /^Mais/ }).click();
			await page
				.getByRole("dialog", { name: "Mais" })
				.getByRole("link", { name: "Despesas" })
				.click();
			await expect(
				page.getByRole("heading", { name: "Despesas", level: 1 }),
			).toBeFocused();
		} else {
			await mainMenu(page).getByRole("link", { name: "Recebimentos" }).click();
			await expect(
				page.getByRole("heading", { name: "Recebimentos", level: 1 }),
			).toBeFocused();
			await accountMenu(page).click();
			await page.getByRole("menuitem", { name: "Minha conta" }).click();
			await expect(
				page.getByRole("heading", { name: "Minha conta", level: 1 }),
			).toBeFocused();
		}

		await page.goto(`${HOME}/atendimentos`);
		await screenReady(page);
		const previous = page.getByRole("button", { name: "Mês anterior" });
		await previous.click();
		await expect(page).toHaveURL(/month=/);
		await expect(previous).toBeFocused();
	});

	test("Tab goes from the tabs into the panel's content, not to the panel", async ({
		page,
	}) => {
		await page.goto(`${HOME}/configuracoes`);
		await screenReady(page);
		await page.getByRole("tab", { name: "Parceiros" }).click();
		await page.keyboard.press("Tab");
		const panel = page.getByRole("tabpanel");
		await expect(panel).not.toBeFocused();
		const insidePanel = await page.evaluate(
			() => document.activeElement?.closest('[role="tabpanel"]') != null,
		);
		expect(insidePanel).toBe(true);
	});

	test("a tab pressed with the mouse shows no focus ring; the arrow keys bring it", async ({
		page,
	}) => {
		await page.goto(`${HOME}/retornos`);
		await screenReady(page);
		const ringOf = (tab: Locator) =>
			tab.evaluate((element) => getComputedStyle(element).boxShadow);
		const upcoming = page.getByRole("tab", { name: /^Próximos/ });
		await upcoming.click();
		await expect(upcoming).toBeFocused();
		expect(await ringOf(upcoming)).toBe("none");

		await page.keyboard.press("ArrowRight");
		const next = page.getByRole("tab", { name: /^Sem data/ });
		await expect(next).toBeFocused();
		expect(await ringOf(next)).not.toBe("none");
	});
});

test.describe("patient picker", () => {
	test("arrows move through the patients, Enter chooses and 'Trocar' comes back", async ({
		page,
	}) => {
		await page.goto(`${HOME}/atendimentos/novo`);
		const search = page.getByRole("combobox", { name: "Paciente" });
		await search.fill("paciente teste");
		const options = page
			.getByRole("listbox", { name: "Resultados" })
			.getByRole("option");
		await expect(options).toHaveCount(2);
		await expect(search).toHaveAttribute("aria-expanded", "true");

		await search.press("ArrowDown");
		await expect(options.nth(0)).toHaveAttribute("aria-selected", "true");
		await expect(search).toHaveAttribute(
			"aria-activedescendant",
			(await options.nth(0).getAttribute("id")) ?? "",
		);
		await search.press("ArrowDown");
		await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
		await expect(options.nth(0)).toHaveAttribute("aria-selected", "false");
		await search.press("ArrowUp");
		await expect(options.nth(0)).toHaveAttribute("aria-selected", "true");
		const chosen = (await options.nth(0).textContent()) ?? "";

		await search.press("Enter");
		const change = page.getByRole("button", { name: "Trocar" });
		await expect(change).toBeFocused();
		await expect(page.getByRole("main")).toContainText(chosen);
		// Still on the form: Enter chose, it did not submit.
		await expect(page.getByRole("heading", { name: "Novo atendimento" })).toBeVisible();

		await change.press("Enter");
		await expect(page.getByRole("combobox", { name: "Paciente" })).toBeFocused();
	});

	test("in a dialog, Escape folds the list first and closes the dialog next", async ({
		page,
	}) => {
		await page.goto(`${HOME}/retornos`);
		const opener = page.getByRole("button", { name: "Novo retorno" });
		await opener.click();
		const dialog = page.getByRole("dialog", { name: "Novo retorno" });
		const search = dialog.getByRole("combobox", { name: "Paciente" });
		await search.fill("agata");
		await expect(dialog.getByRole("option", { name: "Ágata Exemplo" })).toBeVisible();

		await search.press("Escape");
		await expect(dialog).toBeVisible();
		await expect(search).toHaveAttribute("aria-expanded", "false");
		await expect(dialog.getByRole("listbox", { name: "Resultados" })).toBeHidden();
		await expect(search).toHaveValue("agata");

		await search.press("Escape");
		// Something typed: the dialog asks before throwing it away.
		await expect(
			dialog.getByRole("alertdialog", { name: "Descartar alterações?" }),
		).toBeVisible();
		await dialog.getByRole("button", { name: "Descartar" }).click();
		await expect(dialog).toBeHidden();
		await expect(opener).toBeFocused();
	});
});

test("the appointment preview is read out once the typing stops", async ({ page }) => {
	await page.goto(`${HOME}/atendimentos/novo`);
	const preview = page.getByRole("region", { name: "Prévia" });
	const spoken = preview.getByRole("status");
	await expect(spoken).toHaveText("");
	await page.getByLabel("Valor", { exact: true }).pressSequentially("1500");
	// Not on every key: nothing until the numbers stay put for a moment.
	await expect(spoken).toHaveText("");
	await expect(spoken).toHaveText(
		/^Prévia: Imposto.*; Lucro previsto, R\$\s?[\d.,]+\.$/,
	);
});
