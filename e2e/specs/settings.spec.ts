import type { Page } from "@playwright/test";
import { MAIN_USER } from "../support/accounts.ts";
import { expect, test } from "../support/fixtures.ts";
import { layoutProblems } from "../support/layout.ts";
import { brandArea, expectRefused, uniqueName } from "../support/screen.ts";
import {
	activeSwitch,
	addNamedItem,
	addPartner,
	openNewAppointment,
	openSettings,
	optionTexts,
	type SettingsTab,
	settingsRow,
	submitDialog,
} from "../support/settings-screen.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * Configurações, in the workshop "oficina-cadastros". Every record a test
 * creates has a name of its own, and the clinic's parameters are always saved
 * with the same values, so the file passes repeated and in parallel with
 * itself.
 */

const SLUG = WORKSHOPS.settings.slug;

/** What the clinic form is saved with, every time. */
const SAVED_CLINIC = {
	name: "Oficina Cadastros e Parâmetros",
	taxRate: "6,25",
	alertDays: "20",
};

test.describe("clinic data", () => {
	test("saves name, tax rate, alert days and the transfer's due day, and keeps them after a reload", async ({
		page,
	}) => {
		await openSettings(page, SLUG);
		await page.getByLabel("Nome da clínica").fill(SAVED_CLINIC.name);
		await page.getByLabel("Alíquota de nota fiscal").fill(SAVED_CLINIC.taxRate);
		await page.getByLabel("Antecedência do alerta de retorno (dias)").fill("20");
		// Out of the days a month has: refused at the field.
		const dueDay = page.getByLabel("Dia do vencimento do repasse");
		await expect(dueDay).toHaveValue(/^(10|31)$/);
		await dueDay.fill("32");
		await page.getByRole("button", { name: "Salvar", exact: true }).click();
		await expect(dueDay).toHaveAttribute("aria-invalid", "true");
		await dueDay.fill("31");
		await page.getByRole("button", { name: "Salvar", exact: true }).click();
		await expect(page.getByText("Configurações salvas.").first()).toBeVisible();
		// The header shows the new name without a reload.
		await expect(brandArea(page)).toContainText(SAVED_CLINIC.name);

		await page.reload();
		await expect(page.getByLabel("Nome da clínica")).toHaveValue(SAVED_CLINIC.name);
		await expect(page.getByLabel("Alíquota de nota fiscal")).toHaveValue("6,25");
		await expect(
			page.getByLabel("Antecedência do alerta de retorno (dias)"),
		).toHaveValue(SAVED_CLINIC.alertDays);
		await expect(page.getByLabel("Dia do vencimento do repasse")).toHaveValue("31");
		await expect(page).toHaveTitle(`Configurações · ${SAVED_CLINIC.name} · GCOP`);
	});

	test("refuses a tax rate that is not a percentage, or above 100%", async ({
		page,
	}) => {
		await openSettings(page, SLUG);
		const taxRate = page.getByLabel("Alíquota de nota fiscal");

		await taxRate.fill("seis");
		await page.getByRole("button", { name: "Salvar", exact: true }).click();
		await expectRefused(taxRate, "Alíquota inválida. Use um número como 6 ou 6,5.");

		await taxRate.fill("100,01");
		await page.getByRole("button", { name: "Salvar", exact: true }).click();
		await expectRefused(taxRate, "O percentual deve ficar entre 0% e 100%.");

		// Nothing was saved: the form reloads with a valid rate (6 as seeded, or the
		// 6,25 another test of this file saves).
		await page.reload();
		await expect(page.getByLabel("Alíquota de nota fiscal")).toHaveValue(/^6(,25)?$/);
	});

	test("the new appointment's preview uses the clinic's tax rate", async ({ page }) => {
		await openNewAppointment(page, SLUG);
		const invoice = page.getByRole("switch", { name: "Com nota fiscal" });
		if ((await invoice.getAttribute("aria-checked")) !== "true") await invoice.click();
		await expect(
			page
				.getByRole("region", { name: "Prévia" })
				.getByRole("term")
				.filter({ hasText: "Imposto" }),
			// 6% as seeded, or the 6,25% the first test of this group saves.
		).toHaveText(/^\(−\) Imposto \((6|6,25)%\)$/);
	});
});

test.describe("partners", () => {
	test("creates a partner with its commission @phone", async ({ page }, testInfo) => {
		const name = uniqueName(testInfo, "Parceira Nova");
		await openSettings(page, SLUG, "Parceiros");
		await addPartner(page, name, "37,5");
		await expect(settingsRow(page, name)).toContainText("37,5%");
		await expect(page.getByText("Parceiro cadastrado.").first()).toBeVisible();

		await openNewAppointment(page, SLUG);
		const partner = page.getByLabel("Parceiro", { exact: true });
		await partner.selectOption({ label: name });
		await expect(page.getByLabel("Comissão", { exact: true })).toHaveValue("37,5");
	});

	test("edits the name and the commission", async ({ page }, testInfo) => {
		const name = uniqueName(testInfo, "Parceira Editada");
		const renamed = `${name} B`;
		await openSettings(page, SLUG, "Parceiros");
		await addPartner(page, name, "40");

		await page.getByRole("button", { name: `Editar ${name}`, exact: true }).click();
		await expect(page.getByRole("dialog").getByLabel("Comissão")).toHaveValue("40");
		await submitDialog(page, { Nome: renamed, Comissão: "12,25" });
		await expect(page.getByText("Parceiro salvo.").first()).toBeVisible();
		await expect(settingsRow(page, renamed)).toContainText("12,25%");
		await expect(settingsRow(page, name)).toHaveCount(0);

		await page.reload();
		await page.getByRole("tab", { name: "Parceiros" }).click();
		await expect(settingsRow(page, renamed)).toContainText("12,25%");
	});

	test("refuses an invalid commission and keeps the dialog open", async ({
		page,
	}, testInfo) => {
		const name = uniqueName(testInfo, "Parceira Recusada");
		await openSettings(page, SLUG, "Parceiros");
		await page.getByRole("button", { name: "Novo parceiro" }).click();

		await submitDialog(page, { Nome: name, Comissão: "muito" });
		await expectRefused(
			page.getByRole("dialog").getByLabel("Comissão"),
			"Comissão inválida. Use um número como 40 ou 37,5.",
		);
		await submitDialog(page, { Nome: name, Comissão: "101" });
		await expectRefused(
			page.getByRole("dialog").getByLabel("Comissão"),
			"O percentual deve ficar entre 0% e 100%.",
		);

		await page.getByRole("dialog").getByRole("button", { name: "Cancelar" }).click();
		await expect(settingsRow(page, name)).toHaveCount(0);
	});

	test("refuses a name already in use, ignoring case and accents", async ({
		page,
	}, testInfo) => {
		const name = uniqueName(testInfo, "Parceira Ágata");
		await openSettings(page, SLUG, "Parceiros");
		await addPartner(page, name, "40");

		await page.getByRole("button", { name: "Novo parceiro" }).click();
		await submitDialog(page, {
			Nome: name.replace("Ágata", "AGATA").toUpperCase(),
			Comissão: "10",
		});
		const field = page.getByRole("dialog").getByLabel("Nome");
		await expectRefused(field, "Já existe um parceiro com esse nome.");
		await expect(field).toBeFocused();
		await page.getByRole("dialog").getByRole("button", { name: "Cancelar" }).click();
		await expect(page.getByRole("row").filter({ hasText: /AGATA/ })).toHaveCount(0);
	});

	test("a deactivated partner is marked and leaves the appointment form", async ({
		page,
	}, testInfo) => {
		const name = uniqueName(testInfo, "Parceira Desativada");
		await openSettings(page, SLUG, "Parceiros");
		await addPartner(page, name, "40");

		await activeSwitch(page, name).click();
		await expect(page.getByText("Parceiro desativado.").first()).toBeVisible();
		await expect(settingsRow(page, name)).toContainText("Inativo");
		await expect(activeSwitch(page, name)).toHaveAttribute("aria-checked", "false");

		await openNewAppointment(page, SLUG);
		const offered = await optionTexts(page.getByLabel("Parceiro", { exact: true }));
		expect(offered).toContain("Parceira A");
		expect(offered).not.toContain(name);

		// Reactivated, it is offered again.
		await openSettings(page, SLUG, "Parceiros");
		await activeSwitch(page, name).click();
		await expect(page.getByText("Parceiro reativado.").first()).toBeVisible();
		await expect(settingsRow(page, name)).not.toContainText("Inativo");
		await openNewAppointment(page, SLUG);
		expect(await optionTexts(page.getByLabel("Parceiro", { exact: true }))).toContain(
			name,
		);
	});
});

interface NamedList {
	tab: SettingsTab;
	add: string;
	rename: string;
	/** The verb of the button of a row. */
	verb: string;
	duplicate: string;
	sample: string;
	/** The toast after the switch turns the item off. */
	deactivated: string;
	/** Reads what the appointment form offers for this list. */
	offered(page: Page): Promise<string[]>;
}

async function offeredProcedures(page: Page): Promise<string[]> {
	await openNewAppointment(page, SLUG);
	return optionTexts(page.getByLabel("Procedimento"));
}

/** Payment methods only show with "Recebido agora" switched on. */
async function offeredPaymentMethods(page: Page): Promise<string[]> {
	await openNewAppointment(page, SLUG);
	await page.getByRole("switch", { name: "Recebido agora" }).click();
	return optionTexts(page.getByLabel("Forma de pagamento"));
}

const NAMED_LISTS: NamedList[] = [
	{
		tab: "Procedimentos",
		add: "Novo procedimento",
		rename: "Editar procedimento",
		verb: "Editar",
		duplicate: "Já existe um procedimento com esse nome.",
		sample: "Aplicação de Flúor",
		deactivated: "Procedimento desativado.",
		offered: offeredProcedures,
	},
	{
		tab: "Formas de pagamento",
		add: "Nova forma de pagamento",
		rename: "Renomear forma de pagamento",
		verb: "Renomear",
		duplicate: "Já existe uma forma de pagamento com esse nome.",
		sample: "Cartão de Débito",
		deactivated: "Forma de pagamento desativada.",
		offered: offeredPaymentMethods,
	},
];

for (const list of NAMED_LISTS) {
	test.describe(list.tab, () => {
		test("creates and renames an item", async ({ page }, testInfo) => {
			const name = uniqueName(testInfo, list.sample);
			const renamed = `${name} B`;
			await openSettings(page, SLUG, list.tab);
			await addNamedItem(page, list.add, name);
			await expect(page.getByText("Salvo.", { exact: true }).first()).toBeVisible();
			// After saving, focus is back on the button that opened the form.
			await expect(page.getByRole("button", { name: list.add })).toBeFocused();
			expect(await list.offered(page)).toContain(name);

			await openSettings(page, SLUG, list.tab);
			await page
				.getByRole("button", { name: `${list.verb} ${name}`, exact: true })
				.click();
			await expect(
				page.getByRole("dialog").getByRole("heading", { name: list.rename }),
			).toBeVisible();
			await submitDialog(page, { Nome: renamed });
			await expect(settingsRow(page, renamed)).toBeVisible();
			await expect(settingsRow(page, name)).toHaveCount(0);
			// The row re-rendered with the new name; its button keeps the focus.
			await expect(
				page.getByRole("button", { name: `${list.verb} ${renamed}`, exact: true }),
			).toBeFocused();
			expect(await list.offered(page)).toContain(renamed);
		});

		test("lists by name everywhere, whatever the order of registration", async ({
			page,
		}, testInfo) => {
			const tag = uniqueName(testInfo, "Ordem");
			// Registered out of order; accents and capitals do not count.
			const names = ["Órtese", "zinco", "Avulso"].map((first) => `${first} ${tag}`);
			await openSettings(page, SLUG, list.tab);
			for (const name of names) await addNamedItem(page, list.add, name);
			const sorted = [names[2], names[0], names[1]];
			const mine = (texts: string[]) => texts.filter((text) => text.endsWith(tag));
			const cells = await page.getByRole("cell").allInnerTexts();
			expect(mine(cells.map((text) => text.trim()))).toEqual(sorted);
			expect(mine(await list.offered(page))).toEqual(sorted);
		});

		test("refuses a name already in use, ignoring case and accents", async ({
			page,
		}, testInfo) => {
			const name = uniqueName(testInfo, list.sample);
			const sameKey = name
				.normalize("NFD")
				.replace(/\p{Diacritic}/gu, "")
				.toUpperCase();
			await openSettings(page, SLUG, list.tab);
			await addNamedItem(page, list.add, name);

			await page.getByRole("button", { name: list.add }).click();
			await submitDialog(page, { Nome: sameKey });
			await expectRefused(page.getByRole("dialog").getByLabel("Nome"), list.duplicate);
			await page.getByRole("dialog").getByRole("button", { name: "Cancelar" }).click();
			await expect(settingsRow(page, sameKey)).toHaveCount(0);
		});

		test("a deactivated item is marked and leaves the appointment form", async ({
			page,
		}, testInfo) => {
			const name = uniqueName(testInfo, list.sample);
			await openSettings(page, SLUG, list.tab);
			await addNamedItem(page, list.add, name);

			await activeSwitch(page, name).click();
			await expect(page.getByText(list.deactivated).first()).toBeVisible();
			await expect(settingsRow(page, name)).toContainText("Inativo");
			expect(await list.offered(page)).not.toContain(name);

			// Still listed in the settings after a reload, with the badge.
			await openSettings(page, SLUG, list.tab);
			await expect(settingsRow(page, name)).toContainText("Inativo");
		});
	});
}

test("on a phone the tabs stay in one row that scrolls, 44 px tall @phone-only", async ({
	page,
}) => {
	await openSettings(page, SLUG);
	const tabs = page.getByRole("tablist", { name: "Áreas das configurações" });
	const first = tabs.getByRole("tab", { name: "Clínica" });
	const last = tabs.getByRole("tab", { name: "Usuários" });
	const [firstBox, lastBox] = [await first.boundingBox(), await last.boundingBox()];
	if (!firstBox || !lastBox) throw new Error("The tabs must be laid out.");
	// One row: the last tab is beside the first, past the edge of a 390 px screen.
	expect(lastBox.y).toBe(firstBox.y);
	expect(firstBox.height).toBeGreaterThanOrEqual(44);
	await expect(last).not.toBeInViewport();
	await last.click();
	await expect(last).toHaveAttribute("aria-selected", "true");
	await expect(last).toBeInViewport();
});

test("at 360 px the arrow brings the hidden tabs fully in sight; the fade lets taps through @phone-only", async ({
	page,
}) => {
	await page.setViewportSize({ width: 360, height: 640 });
	await openSettings(page, SLUG);
	const tabs = page.getByRole("tablist", { name: "Áreas das configurações" });
	const last = tabs.getByRole("tab", { name: "Usuários" });
	// The row that scrolls: its visible edges, where the fade and the arrow are.
	const row = () =>
		tabs.evaluate((list) => {
			const box = (list.parentElement as HTMLElement).getBoundingClientRect();
			return { left: box.left, right: box.right, middle: box.top + box.height / 2 };
		});
	const edge = await row();

	// Under the fade, away from the arrow: the tap reaches the tab beneath.
	await page.mouse.click(edge.right - 32, edge.middle);
	await expect(tabs.getByRole("tab", { selected: true })).not.toHaveText("Clínica");

	const fullyShown = async () => {
		const box = await last.boundingBox();
		return box !== null && box.x >= edge.left && box.x + box.width <= edge.right;
	};
	let taps = 0;
	while (!(await fullyShown()) && taps < 6) {
		await page.mouse.click(edge.right - 6, edge.middle);
		taps += 1;
		// The row scrolls smoothly; let it settle before measuring.
		await page.waitForTimeout(500);
	}
	expect(await fullyShown()).toBe(true);
	await last.click();
	await expect(last).toHaveAttribute("aria-selected", "true");
});

test.describe("chart of accounts", () => {
	test("starts with the default groups, each with its kind", async ({ page }) => {
		await openSettings(page, SLUG, "Plano de contas");
		const tax = page.getByRole("region", { name: "Impostos", exact: true });
		await expect(tax).toContainText("Só no caixa");
		await expect(tax).toContainText("Impostos sobre a receita");
		const rent = page.getByRole("region", { name: "Ocupação", exact: true });
		await expect(rent).toContainText("Entra no resultado");
	});

	test("adds a group and a category in it, then offers the category to a new expense", async ({
		page,
	}, testInfo) => {
		const group = uniqueName(testInfo, "Educação");
		const category = uniqueName(testInfo, "Cursos");
		await openSettings(page, SLUG, "Plano de contas");
		await page.getByRole("button", { name: "Novo grupo" }).click();
		await submitDialog(page, { Nome: group });
		const section = page.getByRole("region", { name: group, exact: true });
		await expect(section).toContainText("Entra no resultado");

		await section.getByRole("button", { name: `Nova categoria em ${group}` }).click();
		await submitDialog(page, { Nome: category });
		await expect(section.getByText(category, { exact: true })).toBeVisible();

		await page.goto(`/${SLUG}/despesas`);
		await page.getByRole("button", { name: "Nova despesa" }).click();
		const select = page.getByRole("dialog").getByLabel("Categoria", { exact: true });
		expect(await optionTexts(select)).toContain(category);
	});

	test("refuses a category name already in use, ignoring case and accents", async ({
		page,
	}) => {
		await openSettings(page, SLUG, "Plano de contas");
		await page
			.getByRole("region", { name: "Marketing", exact: true })
			.getByRole("button", { name: "Nova categoria em Marketing" })
			.click();
		await submitDialog(page, { Nome: "ALUGUEL E CONDOMINIO" });
		await expectRefused(
			page.getByRole("dialog").getByLabel("Nome"),
			"Já existe uma categoria com esse nome.",
		);
	});
});

test.describe("users", () => {
	test("on a phone the e-mail is whole under the name, said once @phone-only", async ({
		page,
	}) => {
		for (const width of [320, 360]) {
			await page.setViewportSize({ width, height: 800 });
			await openSettings(page, SLUG, "Usuários");
			await expect(page.getByRole("columnheader")).toHaveText(["Nome", "Papel"]);
			const email = settingsRow(page, MAIN_USER.name)
				.getByText(MAIN_USER.email)
				.filter({ visible: true });
			await expect(email).toHaveCount(1);
			expect(await layoutProblems(page)).toEqual([]);
		}
	});

	test("lists who has access, read-only, with the way to the account screen", async ({
		page,
	}) => {
		await openSettings(page, SLUG, "Usuários");
		const row = settingsRow(page, MAIN_USER.name);
		await expect(row).toContainText(MAIN_USER.email);
		await expect(row).toContainText("Responsável");
		const panel = page.getByRole("tabpanel");
		await expect(panel.getByRole("button")).toHaveCount(0);
		await expect(panel.getByRole("textbox")).toHaveCount(0);

		await panel.getByRole("link", { name: "Minha conta" }).click();
		await expect(page.getByRole("heading", { name: "Minha conta" })).toBeVisible();
	});
});
