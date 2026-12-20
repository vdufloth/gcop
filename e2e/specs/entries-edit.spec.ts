import type { Page } from "@playwright/test";
import {
	createAppointment,
	expectEntryPage,
	expectForecast,
	expectStatus,
	fillEntry,
	interactive,
	listRows,
	openNewEntry,
	openReady,
	pickNewPatient,
	receiveOnEntryPage,
	saveEntryForm,
} from "../support/entry-screens.ts";
import { expect, test } from "../support/fixtures.ts";
import { figureOf, uniqueName } from "../support/screen.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * Editing and deleting an entry, and the writes that must stay safe: two tabs
 * on the same entry, a form opened again after a save, a save sent twice, a
 * form left with something typed. Every test has a patient of its own.
 */

const SLUG = WORKSHOPS.entriesEdit.slug;
const CONFLICT =
	"Este registro foi alterado em outra tela. Recarregue para ver a versão atual.";

const amountField = (page: Page) => page.getByLabel("Valor", { exact: true });
const saveButton = (page: Page) =>
	page.getByRole("button", { name: "Salvar", exact: true });

/** From the entry's page to its edit form, ready for typing. */
async function openEdit(page: Page): Promise<void> {
	await page.getByRole("link", { name: "Editar" }).click();
	await expect(page.getByRole("heading", { name: "Editar lançamento" })).toBeVisible();
	await interactive(saveButton(page));
}

test.describe("editing", () => {
	test("another partner brings her rate to the forecast; the receipt keeps its own terms", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Troca");
		await createAppointment(page, SLUG, patient, {
			amount: "400",
			partner: "Parceira A",
			invoice: true,
		});
		// First receipt under Parceira A with invoice: tax 6,00, commission 40,00.
		await receiveOnEntryPage(page, { amount: "100", method: "Pix" });
		const firstReceipt = "Imposto R$ 6,00 · Comissão R$ 40,00 · Lucro R$ 54,00";
		await expect(page.getByText(firstReceipt)).toBeVisible();

		await openEdit(page);
		await expect(page.getByRole("note")).toHaveText(
			"As mudanças valem para os próximos recebimentos; o recebimento já registrado mantém imposto e comissão.",
		);
		await expect(page.getByLabel("Tipo")).toBeDisabled();
		await expect(page.getByLabel("Comissão", { exact: true })).toHaveValue("40");
		await fillEntry(page, { partner: "Parceira B", invoice: false });
		await expect(page.getByLabel("Comissão", { exact: true })).toHaveValue("25");
		await saveEntryForm(page, patient);
		await expect(page.getByText("Lançamento salvo.")).toBeVisible();

		// Forecast with the new terms: no tax, 25% of 400,00.
		await expectForecast(page, {
			taxLabel: "Imposto (sem nota)",
			tax: "R$ 0,00",
			commissionLabel: "Comissão (25%)",
			commission: "R$ 100,00",
			transfer: "R$ 100,00",
			profit: "R$ 300,00",
		});
		await expect(figureOf(page, "Parceiro")).toHaveText("Parceira B");
		await expect(page.getByText(firstReceipt)).toBeVisible();

		// The next receipt freezes the new terms: no tax, 25% of 300,00.
		await receiveOnEntryPage(page, { method: "Dinheiro" });
		await expect(
			page.getByText("Imposto R$ 0,00 · Comissão R$ 75,00 · Lucro R$ 225,00"),
		).toBeVisible();
		await expect(page.getByText(firstReceipt)).toBeVisible();
		await expectStatus(page, "Pago");
	});

	test("an amount below what was received is saved only after a second confirmation", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Menor");
		await createAppointment(page, SLUG, patient, { amount: "100" });
		await receiveOnEntryPage(page);
		await openEdit(page);
		await amountField(page).fill("60");
		await expect(
			page.getByText("O valor fica menor do que o já recebido."),
		).toBeVisible();
		await expect(
			page.getByText("O lançamento ficará com R$ 40,00 pagos a mais."),
		).toBeVisible();

		await saveButton(page).click();
		await expect(
			page.getByRole("heading", { name: "Editar lançamento" }),
		).toBeVisible();
		await page.getByRole("button", { name: "Salvar mesmo assim" }).click();
		await expectEntryPage(page, patient);
		await expect(figureOf(page, "Valor")).toHaveText("R$ 60,00");
		await expect(figureOf(page, "Em aberto")).toHaveText("R$ 0,00");
		await expect(page.getByText("pago a mais R$ 40,00")).toBeVisible();
		await expectStatus(page, "Pago");
	});

	test("the edit form opened again shows what was just saved, never the old copy", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Recente");
		await createAppointment(page, SLUG, patient, { amount: "100" });
		await openEdit(page);
		await amountField(page).fill("200");
		await saveEntryForm(page, patient);
		await expect(figureOf(page, "Valor")).toHaveText("R$ 200,00");

		// A slow server: a form filled from a cached entry would sit there for a
		// while, so the first value the field ever shows is the one read.
		await page.route("**/_serverFn/**", async (route) => {
			await new Promise((resolve) => setTimeout(resolve, 700));
			await route.continue();
		});
		await page.getByRole("link", { name: "Editar" }).click();
		await amountField(page).waitFor();
		expect(await amountField(page).inputValue()).toBe("200,00");
	});

	test("two tabs on the same entry: the second save is refused and can reload", async ({
		page,
		context,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Abas");
		await createAppointment(page, SLUG, patient, { amount: "100" });
		const entryUrl = page.url();
		await openEdit(page);

		const otherTab = await context.newPage();
		await openReady(otherTab, `${entryUrl}/editar`, "Editar lançamento");
		await amountField(otherTab).fill("150");
		await saveEntryForm(otherTab, patient);
		await otherTab.close();

		await page.getByLabel("Observações").fill("Escrito na aba antiga.");
		await saveButton(page).click();
		const refusal = page.getByRole("alert").filter({ hasText: CONFLICT });
		await expect(refusal).toBeVisible();
		await expect(
			page.getByRole("heading", { name: "Editar lançamento" }),
		).toBeVisible();

		// "Recarregar" starts the form over on the other tab's version.
		await refusal.getByRole("button", { name: "Recarregar" }).click();
		await expect(amountField(page)).toHaveValue("150,00");
		await expect(refusal).toBeHidden();
		await page.getByLabel("Observações").fill("Escrito depois de recarregar.");
		await saveEntryForm(page, patient);
		await expect(figureOf(page, "Valor")).toHaveText("R$ 150,00");
		await expect(figureOf(page, "Observações")).toHaveText(
			"Escrito depois de recarregar.",
		);
	});
});

/** How many entries the current month lists for a patient. */
async function expectListedOnce(page: Page, patient: string): Promise<void> {
	await openReady(page, `/${SLUG}/lancamentos`, "Lançamentos");
	await page.getByLabel("Filtrar por paciente ou pagador").fill(patient);
	await expect(page.getByText("1 lançamento no filtro")).toBeVisible();
	await expect(listRows(page)).toHaveCount(1);
}

test.describe("saving twice", () => {
	test("a double click on Salvar creates one entry", async ({ page }, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Duplo");
		await openNewEntry(page, SLUG);
		await pickNewPatient(page, patient);
		await fillEntry(page, { amount: "90" });
		await saveButton(page).dblclick();
		await expectEntryPage(page, patient);
		await expectListedOnce(page, patient);
	});

	test("the same create request sent again answers the same entry and writes nothing", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Repetido");
		await openNewEntry(page, SLUG);
		await pickNewPatient(page, patient);
		await fillEntry(page, { amount: "90" });
		await page.getByRole("switch", { name: "Recebido agora" }).check();
		// The form sends the ids it made when it opened; the write is this POST.
		const sent = page.waitForRequest(
			(request) => request.method() === "POST" && request.url().includes("/_serverFn/"),
		);
		await saveButton(page).click();
		const create = await sent;
		await expectEntryPage(page, patient);
		const entryId = page.url().split("/").pop() ?? "";

		const again = await page.request.post(create.url(), {
			headers: await create.allHeaders(),
			data: create.postDataBuffer() ?? undefined,
		});
		expect(again.status()).toBe(200);
		expect(await again.text()).toContain(entryId);

		await page.reload();
		await expect(page.getByRole("button", { name: /^Editar recebimento/ })).toHaveCount(
			1,
		);
		await expectListedOnce(page, patient);
	});
});

test.describe("leaving the form", () => {
	test("with something typed it asks first; untouched it just leaves", async ({
		page,
	}) => {
		const questions: string[] = [];
		let answer = false;
		page.on("dialog", async (dialog) => {
			questions.push(dialog.message());
			await (answer ? dialog.accept() : dialog.dismiss());
		});
		const backLink = page.getByRole("main").getByRole("link", { name: "Lançamentos" });
		const list = page.getByRole("heading", { name: "Lançamentos", level: 1 });

		await openNewEntry(page, SLUG);
		await amountField(page).fill("55");
		await backLink.click();
		await expect
			.poll(() => questions)
			.toEqual(["Descartar as alterações deste formulário?"]);
		// Refused: still on the form, with what was typed (the field wrote it out in full).
		await expect(amountField(page)).toHaveValue("55,00");
		await expect(page.getByRole("heading", { name: "Novo lançamento" })).toBeVisible();

		answer = true;
		await backLink.click();
		await expect(list).toBeVisible();
		expect(questions).toHaveLength(2);

		await openNewEntry(page, SLUG);
		await backLink.click();
		await expect(list).toBeVisible();
		expect(questions).toHaveLength(2);
	});
});

test.describe("deleting", () => {
	const blocked = (page: Page) =>
		page.getByRole("dialog", { name: "Este lançamento não pode ser excluído" });

	test("an entry with a receipt and a follow-up says why it cannot be deleted", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Preso");
		await createAppointment(page, SLUG, patient, { amount: "100" });
		await receiveOnEntryPage(page, { amount: "40" });

		await page.getByRole("button", { name: "Excluir", exact: true }).click();
		await expect(blocked(page)).toContainText(
			"Ele tem 1 recebimento. Exclua-o antes, ou edite o lançamento.",
		);
		// Nothing to confirm: only a way out.
		await expect(blocked(page).getByRole("button", { name: "Excluir" })).toHaveCount(0);
		// Two ways out with the same name: the corner "x" and the footer button.
		await blocked(page).getByRole("button", { name: "Fechar" }).last().click();

		await page.getByRole("button", { name: "Agendar retorno" }).click();
		const followUp = page.getByRole("dialog");
		await followUp.getByRole("button", { name: "Salvar", exact: true }).click();
		await expect(followUp).toBeHidden();
		await expect(
			page.getByText("Nenhum retorno a partir deste atendimento."),
		).toBeHidden();

		await page.getByRole("button", { name: "Excluir", exact: true }).click();
		await expect(blocked(page)).toContainText(
			"Ele tem 1 recebimento e 1 retorno. Exclua-os antes, ou edite o lançamento.",
		);
	});

	test("an entry with nothing linked is deleted after a confirmation", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Apagado");
		await createAppointment(page, SLUG, patient, { amount: "100" });
		await page.getByRole("button", { name: "Excluir", exact: true }).click();
		const confirmation = page.getByRole("dialog", { name: "Excluir lançamento?" });
		await expect(confirmation).toContainText("A exclusão não pode ser desfeita.");
		await confirmation.getByRole("button", { name: "Excluir" }).click();

		await expect(page.getByText("Lançamento excluído.")).toBeVisible();
		await expect(
			page.getByRole("heading", { name: "Lançamentos", level: 1 }),
		).toBeVisible();
		await page.getByLabel("Filtrar por paciente ou pagador").fill(patient);
		await expect(page.getByText("Nenhum lançamento com esses filtros.")).toBeVisible();
	});
});
