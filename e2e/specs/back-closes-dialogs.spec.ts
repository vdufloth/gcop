import type { Locator, Page } from "@playwright/test";
import { MAIN_USER } from "../support/accounts.ts";
import { createAppointment } from "../support/appointment-screens.ts";
import { LONG_MONTH } from "../support/appointment-workshop-data.ts";
import { expect, signIn, test } from "../support/fixtures.ts";
import { openFollowUps } from "../support/follow-up-screen.ts";
import {
	openPatients,
	patientDialog,
	patientRows,
	searchPatients,
	startPatient,
} from "../support/patient-screen.ts";
import {
	accountMenu,
	askToSignOut,
	openScreen,
	recordRows,
	showMore,
	uniqueName,
} from "../support/screen.ts";
import { SIGNED_OUT } from "../support/sessions.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * The browser's "back" with a dialog open: it closes the dialog, the top one
 * first, and the screen stays as it was. Closed in any other way, a dialog
 * leaves no step in the history. The sheets of the bottom bar are in
 * bottom-bar.spec.ts, and the "sign in again" dialog in session-leaving.spec.ts.
 */

const SLUG = WORKSHOPS.backDialogs.slug;
const LOSE_FORM = "Descartar as alterações deste formulário?";

/** The browser's own buttons: `page.goBack()` waits for a page load that may not come. */
const press = (page: Page, steps: number) =>
	page.evaluate((delta) => window.history.go(delta), steps);

/** Time for something that must not happen. */
const quietly = (page: Page) => page.waitForTimeout(400);

const heading = (page: Page, name: string) =>
	page.getByRole("heading", { name, level: 1 });

const expenseDialog = (page: Page) =>
	page.getByRole("dialog", { name: "Nova despesa" });

const scrollY = (page: Page) => page.evaluate(() => window.scrollY);

/** Answers the browser's questions with `answers`, in order, and tells what was asked. */
function answerQuestions(page: Page, answers: boolean[]): string[] {
	const asked: string[] = [];
	page.on("dialog", async (question) => {
		asked.push(question.message());
		if (answers.shift()) await question.accept();
		else await question.dismiss();
	});
	return asked;
}

/** The home and then Despesas, by a link: a screen with another one behind it. */
async function openExpenses(page: Page, isPhone: boolean): Promise<void> {
	await openScreen(page, `/${SLUG}`, "Início");
	if (isPhone) {
		await page.getByRole("button", { name: /^Mais/ }).click();
		const sheet = page.getByRole("dialog", { name: "Mais" });
		await sheet.getByRole("link", { name: "Despesas" }).click();
	} else {
		await page.getByRole("link", { name: "Despesas", exact: true }).first().click();
	}
	await expect(heading(page, "Despesas")).toBeVisible();
	await expect(page.getByRole("dialog")).toHaveCount(0);
}

async function openNewExpense(page: Page): Promise<Locator> {
	await page.getByRole("button", { name: "Nova despesa" }).click();
	await expect(expenseDialog(page)).toBeVisible();
	return expenseDialog(page);
}

async function expectStillOnExpenses(page: Page): Promise<void> {
	await expect(expenseDialog(page)).toBeHidden();
	await expect(heading(page, "Despesas")).toBeVisible();
	await expect(page).toHaveURL(/\/despesas(\?|$)/);
}

/** The next "back" is an ordinary one. */
async function expectNoStepLeft(page: Page): Promise<void> {
	await quietly(page);
	await press(page, -1);
	await expect(heading(page, "Início")).toBeVisible();
	await expect(page).toHaveURL(new RegExp(`/${SLUG}$`));
}

test("closes the dialog, and the focus goes back to its button @phone @webkit", async ({
	page,
	isPhone,
}) => {
	await openExpenses(page, isPhone);
	await openNewExpense(page);
	await press(page, -1);
	await expectStillOnExpenses(page);
	await expect(page.getByRole("button", { name: "Nova despesa" })).toBeFocused();
	await expectNoStepLeft(page);
});

test("the list stays where it was: month, rows and scroll position @phone", async ({
	page,
}) => {
	const { slug } = WORKSHOPS.receipts;
	await openScreen(page, `/${slug}/recebimentos?month=${LONG_MONTH}`, "Recebimentos");
	await showMore(page);
	const rows = await recordRows(page).count();
	const edit = page.getByRole("main").getByRole("button", { name: /^Editar/ });
	const opener = edit.nth((await edit.count()) - 3);
	await opener.scrollIntoViewIfNeeded();
	const place = await scrollY(page);
	expect(place).toBeGreaterThan(300);
	await opener.click();
	await expect(page.getByRole("dialog")).toBeVisible();
	await press(page, -1);
	await expect(page.getByRole("dialog")).toBeHidden();
	await expect(opener).toBeFocused();
	await expect(recordRows(page)).toHaveCount(rows);
	expect(Math.abs((await scrollY(page)) - place)).toBeLessThanOrEqual(2);
	await expect(page).toHaveURL(new RegExp(`month=${LONG_MONTH}$`));
});

test("with something typed it asks once; refused, everything stays @phone @webkit", async ({
	page,
	isPhone,
}) => {
	const asked = answerQuestions(page, [false, false, true]);
	await openExpenses(page, isPhone);
	const dialog = await openNewExpense(page);
	const name = dialog.getByLabel("Descrição", { exact: true });
	await name.fill("Digitada e não salva");
	await dialog.getByLabel("Valor", { exact: true }).fill("12,34");
	for (const times of [1, 2]) {
		await press(page, -1);
		await expect.poll(() => asked.length).toBe(times);
		await quietly(page);
		await expect(name).toHaveValue("Digitada e não salva");
		await expect(dialog.getByLabel("Valor", { exact: true })).toHaveValue("12,34");
	}
	const kept = await page.evaluate(() =>
		JSON.stringify([window.location.href, window.history.state]),
	);
	expect(decodeURIComponent(kept)).not.toMatch(/digitada|12,34/i);

	await press(page, -1);
	await expectStillOnExpenses(page);
	await expectNoStepLeft(page);
	expect(asked).toEqual([LOSE_FORM, LOSE_FORM, LOSE_FORM]);
});

test("two steps at once ask once too; refused, 'back' still closes the dialog", async ({
	page,
	isPhone,
}) => {
	const asked = answerQuestions(page, [false, true]);
	await openExpenses(page, isPhone);
	const dialog = await openNewExpense(page);
	const name = dialog.getByLabel("Descrição", { exact: true });
	await name.fill("Digitada e não salva");
	await press(page, -2);
	await expect.poll(() => asked.length).toBe(1);
	await quietly(page);
	await expect(name).toHaveValue("Digitada e não salva");
	await press(page, -1);
	await expectStillOnExpenses(page);
	await expectNoStepLeft(page);
	expect(asked).toEqual([LOSE_FORM, LOSE_FORM]);
});

test("the question inside the dialog is what 'back' leaves first", async ({
	page,
	isPhone,
}) => {
	const asked = answerQuestions(page, []);
	await openExpenses(page, isPhone);
	const dialog = await openNewExpense(page);
	await dialog.getByLabel("Descrição", { exact: true }).fill("Digitada");
	await page.keyboard.press("Escape");
	const question = dialog.getByRole("alertdialog");
	await expect(question).toBeVisible();
	await press(page, -1);
	await expect(question).toBeHidden();
	await expect(dialog.getByLabel("Descrição", { exact: true })).toHaveValue("Digitada");
	expect(asked).toEqual([]);
});

test("closed in any other way it leaves no step, and 'forward' opens nothing @phone", async ({
	page,
	isPhone,
}, testInfo) => {
	await openExpenses(page, isPhone);
	const save = async (dialog: Locator) => {
		await dialog
			.getByLabel("Descrição", { exact: true })
			.fill(uniqueName(testInfo, "Despesa Volta"));
		await dialog.getByLabel("Categoria", { exact: true }).selectOption({ index: 1 });
		await dialog.getByLabel("Valor", { exact: true }).fill("10");
		await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
	};
	const closings: ((dialog: Locator) => Promise<void>)[] = [
		() => page.keyboard.press("Escape"),
		(dialog) => dialog.getByRole("button", { name: "Fechar" }).click(),
		(dialog) => dialog.getByRole("button", { name: "Cancelar" }).click(),
		save,
	];
	for (const close of closings) {
		await close(await openNewExpense(page));
		await expectStillOnExpenses(page);
	}
	await quietly(page);
	await press(page, 1);
	await quietly(page);
	await expectStillOnExpenses(page);
	await expectNoStepLeft(page);

	// And from the page before, forward to it and beyond.
	await press(page, 2);
	await expect(heading(page, "Despesas")).toBeVisible();
	await quietly(page);
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await expectNoStepLeft(page);
});

test("a dialog over another closes first @phone", async ({ page }) => {
	const asked = answerQuestions(page, [true]);
	await openFollowUps(page, SLUG);
	await page.getByRole("button", { name: "Novo retorno" }).click();
	const outer = page.getByRole("dialog", { name: "Novo retorno" });
	await outer.getByLabel("Observações").fill("Do retorno");
	await outer.getByLabel("Paciente", { exact: true }).fill("Paciente Que Não Existe");
	await outer.getByRole("button", { name: "Cadastrar novo paciente" }).click();
	const inner = patientDialog(page);
	await expect(inner).toBeVisible();

	await press(page, -1);
	await expect(inner).toBeHidden();
	await expect(outer.getByLabel("Observações")).toHaveValue("Do retorno");
	expect(asked).toEqual([]);
	await press(page, -1);
	await expect(outer).toBeHidden();
	expect(asked).toEqual([LOSE_FORM]);
	await expect(heading(page, "Retornos")).toBeVisible();
});

test("while it saves 'back' waits, and it is saved once @phone", async ({
	page,
}, testInfo) => {
	const asked = answerQuestions(page, []);
	const name = uniqueName(testInfo, "Paciente Volta");
	await openPatients(page, SLUG);
	const dialog = await startPatient(page, { name });
	await page.route("**/_serverFn/**", async (route) => {
		await new Promise((done) => setTimeout(done, 1500));
		await route.continue();
	});
	await dialog.getByRole("button", { name: "Cadastrar" }).click();
	for (let times = 0; times < 2; times += 1) {
		await press(page, -1);
		await quietly(page);
		await expect(dialog.getByRole("button", { name: "Salvando…" })).toBeVisible();
	}
	await expect(page.getByText("Paciente cadastrado.")).toBeVisible();
	await expect(dialog).toBeHidden();
	await page.unrouteAll({ behavior: "wait" });
	expect(asked).toEqual([]);
	await searchPatients(page, name);
	await expect(patientRows(page, name)).toHaveCount(1);
});

test("reloaded with a dialog open, the page has no step to nothing @phone @webkit", async ({
	page,
	isPhone,
}) => {
	await openExpenses(page, isPhone);
	await openNewExpense(page);
	await quietly(page);
	await page.reload();
	await expectStillOnExpenses(page);
	await quietly(page);
	expect(await page.evaluate(() => window.history.state.gcopBackEntry)).toBeUndefined();
	// The dialog works as on a page just opened.
	await openNewExpense(page);
	await press(page, -1);
	await expectStillOnExpenses(page);
	await expectNoStepLeft(page);
});

test.describe("a form asked for in the address", () => {
	test("closes over its list, and does not open again @phone", async ({ page }) => {
		await openScreen(page, `/${SLUG}`, "Início");
		await page.goto(`/${SLUG}/despesas?new=true`);
		await expect(expenseDialog(page)).toBeVisible();
		await quietly(page);
		await press(page, -1);
		await expectStillOnExpenses(page);
		await expect(page).not.toHaveURL(/new=/);
		await quietly(page);
		await press(page, 1);
		await quietly(page);
		await expectStillOnExpenses(page);
		await expect(page).not.toHaveURL(/new=/);
		await expectNoStepLeft(page);
	});

	test("reloaded, it opens again and 'back' still closes it, asking once", async ({
		page,
	}) => {
		const asked = answerQuestions(page, [true]);
		await openScreen(page, `/${SLUG}`, "Início");
		await page.goto(`/${SLUG}/despesas?new=true`);
		await expect(expenseDialog(page)).toBeVisible();
		await quietly(page);
		await page.reload();
		await expenseDialog(page).getByLabel("Descrição", { exact: true }).fill("Digitada");
		await quietly(page);
		await press(page, -1);
		await expectStillOnExpenses(page);
		await expect(page).not.toHaveURL(/new=/);
		await expectNoStepLeft(page);
		expect(asked).toEqual([LOSE_FORM]);
	});

	test("by the '+' on its own list, the list does not move @phone-only", async ({
		page,
	}) => {
		const { slug } = WORKSHOPS.receipts;
		await openScreen(page, `/${slug}`, "Início");
		await openScreen(page, `/${slug}/recebimentos?month=${LONG_MONTH}`, "Recebimentos");
		await page.evaluate(() => window.scrollTo(0, 500));
		await expect.poll(() => scrollY(page)).toBe(500);
		const plus = page.getByRole("button", { name: "Registrar", exact: true });
		await plus.click();
		const sheet = page.getByRole("dialog", { name: "Registrar", exact: true });
		await sheet.getByRole("link", { name: /^Recebimento/ }).click();
		const dialog = page.getByRole("dialog", { name: "Registrar recebimento" });
		await expect(dialog).toBeVisible();
		await expect(sheet).toBeHidden();
		await press(page, -1);
		await expect(dialog).toBeHidden();
		await expect(page).toHaveURL(new RegExp(`recebimentos\\?month=${LONG_MONTH}$`));
		await expect(plus).toBeFocused();
		await quietly(page);
		expect(await scrollY(page)).toBe(500);
		// One entry only: the next "back" is of the screen before.
		await press(page, -1);
		await expect(heading(page, "Início")).toBeVisible();
	});

	test("by the '+' on another screen, 'back' leaves the list and then goes there @phone-only", async ({
		page,
	}) => {
		await openScreen(page, `/${SLUG}`, "Início");
		await page.getByRole("button", { name: "Registrar" }).click();
		const sheet = page.getByRole("dialog", { name: "Registrar", exact: true });
		await sheet.getByRole("link", { name: /^Despesa/ }).click();
		await expect(expenseDialog(page)).toBeVisible();
		await quietly(page);
		await press(page, -1);
		await expectStillOnExpenses(page);
		await expectNoStepLeft(page);
	});
});

test("several steps away with a dialog open: the page there keeps its 'forward' @phone", async ({
	page,
	isPhone,
}) => {
	await openExpenses(page, isPhone);
	await openNewExpense(page);
	const before = await page.evaluate(() => window.history.length);
	await press(page, -2);
	await expect(heading(page, "Início")).toBeVisible();
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await quietly(page);
	expect(await page.evaluate(() => window.history.length)).toBe(before);
	expect(await page.evaluate(() => window.history.state.gcopBackEntry)).toBeUndefined();
	await press(page, 1);
	await expect(heading(page, "Despesas")).toBeVisible();
});

test("the same between months of one screen: the dialog does not stay over the other", async ({
	page,
	isPhone,
}) => {
	await openExpenses(page, isPhone);
	await page.getByRole("button", { name: "Mês anterior" }).click();
	await expect(page).toHaveURL(/month=2027-02/);
	await openNewExpense(page);
	const before = await page.evaluate(() => window.history.length);
	await press(page, -2);
	await expect(page).not.toHaveURL(/month=2027-02/);
	await expect(expenseDialog(page)).toBeHidden();
	await quietly(page);
	expect(await page.evaluate(() => window.history.length)).toBe(before);
	await press(page, 1);
	await expect(page).toHaveURL(/month=2027-02/);
});

test.describe("the account menu", () => {
	test("closes on 'back', and leaves no step in any other way @phone", async ({
		page,
		isPhone,
	}) => {
		await openExpenses(page, isPhone);
		const menu = page.getByRole("menu");
		for (const close of [
			() => press(page, -1),
			() => page.keyboard.press("Escape"),
			() => page.mouse.click(300, 400),
		]) {
			await accountMenu(page).click();
			await expect(menu).toBeVisible();
			await close();
			await expect(menu).toBeHidden();
			await expectStillOnExpenses(page);
		}
		await quietly(page);
		await accountMenu(page).click();
		await page.getByRole("menuitem", { name: "Minha conta" }).click();
		await expect(heading(page, "Minha conta")).toBeFocused();
		await quietly(page);
		await press(page, -1);
		await expectStillOnExpenses(page);
		await expectNoStepLeft(page);
	});

	test("the question of 'Sair' closes on 'back' too @phone", async ({
		page,
		isPhone,
	}) => {
		await openExpenses(page, isPhone);
		const asking = await askToSignOut(page);
		await quietly(page);
		await press(page, -1);
		await expect(asking).toBeHidden();
		await expectStillOnExpenses(page);
		await expect(accountMenu(page)).toBeFocused();
		await expectNoStepLeft(page);
	});

	test.describe("signing out", () => {
		test.use({ storageState: SIGNED_OUT });

		test("comes right after the screen, with no step between @phone", async ({
			page,
			isPhone,
		}) => {
			await signIn(page, MAIN_USER);
			await openExpenses(page, isPhone);
			const before = await page.evaluate(() => window.history.length);
			const asking = await askToSignOut(page);
			await asking.getByRole("button", { name: "Sair", exact: true }).click();
			await expect(page.getByLabel("Senha")).toBeVisible();
			expect(await page.evaluate(() => window.history.length)).toBe(before + 1);
		});
	});
});

test.describe("'back' after deleting", () => {
	test("a patient opened from the list: it is out of the way @phone", async ({
		page,
	}, testInfo) => {
		const name = uniqueName(testInfo, "Paciente Apagado");
		await openScreen(page, `/${SLUG}`, "Início");
		await page.getByRole("link", { name: "Pacientes", exact: true }).first().click();
		await expect(heading(page, "Pacientes")).toBeVisible();
		const dialog = await startPatient(page, { name });
		await dialog.getByRole("button", { name: "Cadastrar" }).click();
		await page.getByRole("button", { name: "Abrir ficha" }).click();
		await expect(heading(page, name)).toBeVisible();
		await page.getByRole("button", { name: "Excluir", exact: true }).click();
		await page.getByRole("dialog").getByRole("button", { name: "Excluir" }).click();
		await expect(page.getByText("Paciente excluído.")).toBeVisible();
		await expect(heading(page, "Pacientes")).toBeVisible();
		await expect(patientRows(page, name)).toHaveCount(0);
		await expectNoStepLeft(page);
	});

	test("an appointment opened by its address: the list takes its place @phone", async ({
		page,
	}, testInfo) => {
		const name = uniqueName(testInfo, "Paciente Apagado");
		await createAppointment(page, SLUG, name, { amount: "100" });
		const address = page.url();
		await openScreen(page, `/${SLUG}`, "Início");
		await page.goto(address);
		await expect(heading(page, name)).toBeVisible();
		await page.getByRole("button", { name: "Excluir", exact: true }).click();
		await page.getByRole("dialog").getByRole("button", { name: "Excluir" }).click();
		await expect(page.getByText("Atendimento excluído.")).toBeVisible();
		await expect(heading(page, "Atendimentos")).toBeVisible();
		await expectNoStepLeft(page);
	});
});
