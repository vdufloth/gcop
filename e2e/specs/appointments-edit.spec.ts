import type { Page } from "@playwright/test";
import {
	createAppointment,
	expectAppointmentPage,
	expectForecast,
	expectStatus,
	fillAppointment,
	interactive,
	listRows,
	openNewAppointment,
	openReady,
	pickNewPatient,
	receiveOnAppointmentPage,
	saveAppointmentForm,
} from "../support/appointment-screens.ts";
import { expect, test } from "../support/fixtures.ts";
import { expectDanger, figureOf, notices, uniqueName } from "../support/screen.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * Editing and deleting an appointment, and the writes that must stay safe: two tabs
 * on the same appointment, a form opened again after a save, a save sent twice, a
 * form left with something typed. Every test has a patient of its own.
 */

const SLUG = WORKSHOPS.appointmentsEdit.slug;
const CONFLICT =
	"Este registro foi alterado em outra tela. Recarregue para ver a versão atual.";

const amountField = (page: Page) => page.getByLabel("Valor", { exact: true });
const saveButton = (page: Page) =>
	page.getByRole("button", { name: "Salvar", exact: true });

/** From the appointment's page to its edit form, ready for typing. */
async function openEdit(page: Page): Promise<void> {
	await page.getByRole("link", { name: "Editar" }).click();
	await expect(page.getByRole("heading", { name: "Editar atendimento" })).toBeVisible();
	await interactive(saveButton(page));
}

test.describe("editing", () => {
	test("“back” after “Cancelar” does not open the form again", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Desiste");
		await createAppointment(page, SLUG, patient, { amount: "100" });
		await page.goto(`/${SLUG}/atendimentos`);
		await page.getByRole("link", { name: patient }).first().click();
		await openEdit(page);
		await page.getByRole("link", { name: "Cancelar" }).click();
		await expect(page.getByRole("link", { name: "Editar" })).toBeVisible();
		await page.goBack();
		await expect(
			page.getByRole("heading", { name: "Atendimentos", level: 1 }),
		).toBeVisible();
	});

	test("another partner brings her rate to the forecast; the receipt keeps its own terms", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Troca");
		await createAppointment(page, SLUG, patient, {
			amount: "400",
			partner: "Parceira A",
			invoice: true,
			issued: false,
		});
		// First receipt under Parceira A at 40%.
		await receiveOnAppointmentPage(page, { amount: "100", method: "Pix" });
		const firstReceipt = page.getByText("Comissão R$ 40,00", { exact: true });
		await expect(firstReceipt).toBeVisible();

		await openEdit(page);
		await expect(page.getByRole("note")).toHaveText(
			"As mudanças valem para os próximos recebimentos; o recebimento já registrado mantém a comissão.",
		);
		await expect(page.getByLabel("Comissão", { exact: true })).toHaveValue("40");
		await fillAppointment(page, { partner: "Parceira B", invoice: false });
		await expect(page.getByLabel("Comissão", { exact: true })).toHaveValue("25");
		await saveAppointmentForm(page, patient);
		await expect(page.getByText("Atendimento salvo.")).toBeVisible();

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
		await expect(firstReceipt).toBeVisible();

		// The next receipt freezes the new terms: 25% of 300,00.
		await receiveOnAppointmentPage(page, { method: "Dinheiro" });
		await expect(page.getByText("Comissão R$ 75,00", { exact: true })).toBeVisible();
		await expect(firstReceipt).toBeVisible();
		await expectStatus(page, "Pago");
	});

	test("an amount below what was received is saved only after a second confirmation", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Menor");
		await createAppointment(page, SLUG, patient, { amount: "100" });
		await receiveOnAppointmentPage(page);
		await openEdit(page);
		await amountField(page).fill("60");
		await expect(
			page.getByText("O valor fica menor do que o já recebido."),
		).toBeVisible();
		await expect(
			page.getByText("O atendimento ficará com R$ 40,00 pagos a mais."),
		).toBeVisible();

		await saveButton(page).click();
		await expect(
			page.getByRole("heading", { name: "Editar atendimento" }),
		).toBeVisible();
		await page.getByRole("button", { name: "Salvar mesmo assim" }).click();
		await expectAppointmentPage(page, patient);
		await expect(figureOf(page, "Valor")).toHaveText("R$ 60,00");
		await expect(figureOf(page, "Em aberto")).toHaveText("R$ 0,00");
		await expect(page.getByText("pago a mais R$ 40,00")).toBeVisible();
		await expectStatus(page, "Pago");
	});

	test("“back” after saving opens neither form again @phone", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Volta");
		await openReady(page, `/${SLUG}/atendimentos`, "Atendimentos");
		await page.getByRole("link", { name: "Novo atendimento" }).click();
		await pickNewPatient(page, patient);
		await fillAppointment(page, { amount: "100" });
		await saveAppointmentForm(page, patient);
		await openEdit(page);
		await amountField(page).fill("200");
		await saveAppointmentForm(page, patient);
		await expect(figureOf(page, "Valor")).toHaveText("R$ 200,00");
		await page.goBack();
		await expect(page.getByRole("heading", { name: "Atendimentos" })).toBeVisible();
		await expect(listRows(page).filter({ hasText: patient })).toHaveCount(1);
	});

	test("the edit form opened again shows what was just saved, never the old copy", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Recente");
		await createAppointment(page, SLUG, patient, { amount: "100" });
		await openEdit(page);
		await amountField(page).fill("200");
		await saveAppointmentForm(page, patient);
		await expect(figureOf(page, "Valor")).toHaveText("R$ 200,00");

		// A slow server: a form filled from a cached appointment would sit there for a
		// while, so the first value the field ever shows is the one read.
		await page.route("**/_serverFn/**", async (route) => {
			await new Promise((resolve) => setTimeout(resolve, 700));
			await route.continue();
		});
		await page.getByRole("link", { name: "Editar" }).click();
		await amountField(page).waitFor();
		expect(await amountField(page).inputValue()).toBe("200,00");
	});

	test("two tabs on the same appointment: the second save is refused and can reload", async ({
		page,
		context,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Abas");
		await createAppointment(page, SLUG, patient, { amount: "100" });
		const appointmentUrl = page.url();
		await openEdit(page);

		const otherTab = await context.newPage();
		await openReady(otherTab, `${appointmentUrl}/editar`, "Editar atendimento");
		await amountField(otherTab).fill("150");
		await saveAppointmentForm(otherTab, patient);
		await otherTab.close();

		await page.getByLabel("Observações").fill("Escrito na aba antiga.");
		await saveButton(page).click();
		const refusal = page.getByRole("alert").filter({ hasText: CONFLICT });
		await expect(refusal).toBeVisible();
		await expect(
			page.getByRole("heading", { name: "Editar atendimento" }),
		).toBeVisible();

		// Only loading it again solves it: typing on does not take the message away.
		await expect(refusal).toBeFocused();
		await page.getByLabel("Observações").fill("Escrito mais um pouco.");
		await expect(refusal).toBeVisible();

		// "Recarregar" starts the form over on the other tab's version.
		await refusal.getByRole("button", { name: "Recarregar" }).click();
		await expect(amountField(page)).toHaveValue("150,00");
		await expect(refusal).toBeHidden();
		await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
		await page.getByLabel("Observações").fill("Escrito depois de recarregar.");
		await saveAppointmentForm(page, patient);
		await expect(figureOf(page, "Valor")).toHaveText("R$ 150,00");
		await expect(figureOf(page, "Observações")).toHaveText(
			"Escrito depois de recarregar.",
		);
	});
});

test("an appointment of another month says which, on creating and on moving it", async ({
	page,
}, testInfo) => {
	const patient = uniqueName(testInfo, "Paciente Mudou");
	await createAppointment(page, SLUG, patient, { amount: "100", date: "2027-02-10" });
	const created = notices(page).filter({
		hasText: "Atendimento criado em fevereiro de 2027.",
	});
	await expect(created).toBeVisible();
	await openEdit(page);
	await amountField(page).fill("110");
	await saveAppointmentForm(page, patient);
	// Same month as before: nothing to say about it.
	await expect(page.getByText("Atendimento salvo.", { exact: true })).toBeVisible();
	await openEdit(page);
	await page.getByLabel("Data", { exact: true }).fill("2027-01-12");
	await saveAppointmentForm(page, patient);
	await notices(page)
		.filter({ hasText: "Atendimento salvo em janeiro de 2027." })
		.getByRole("button", { name: "Ver o mês" })
		.click();
	await expect(page).toHaveURL(/atendimentos\?month=2027-01/);
	await page.getByLabel("Filtrar por paciente").fill(patient);
	await expect(listRows(page)).toHaveCount(1);
});

/** How many appointments the current month lists for a patient. */
async function expectListedOnce(page: Page, patient: string): Promise<void> {
	await openReady(page, `/${SLUG}/atendimentos`, "Atendimentos");
	await page.getByLabel("Filtrar por paciente").fill(patient);
	await expect(page.getByText("1 atendimento no filtro")).toBeVisible();
	await expect(listRows(page)).toHaveCount(1);
}

test.describe("saving twice", () => {
	test("a double click on Salvar creates one appointment", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Duplo");
		await openNewAppointment(page, SLUG);
		await pickNewPatient(page, patient);
		await fillAppointment(page, { amount: "90" });
		await saveButton(page).dblclick();
		await expectAppointmentPage(page, patient);
		await expectListedOnce(page, patient);
	});

	test("the same create request sent again answers the same appointment and writes nothing", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Repetido");
		await openNewAppointment(page, SLUG);
		await pickNewPatient(page, patient);
		await fillAppointment(page, { amount: "90" });
		await page.getByRole("switch", { name: "Recebido agora" }).check();
		// The form sends the ids it made when it opened; the write is this POST.
		const sent = page.waitForRequest(
			(request) => request.method() === "POST" && request.url().includes("/_serverFn/"),
		);
		await saveButton(page).click();
		const create = await sent;
		await expectAppointmentPage(page, patient);
		const appointmentId = page.url().split("/").pop() ?? "";

		const again = await page.request.post(create.url(), {
			headers: await create.allHeaders(),
			data: create.postDataBuffer() ?? undefined,
		});
		expect(again.status()).toBe(200);
		expect(await again.text()).toContain(appointmentId);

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
		const backLink = page.getByRole("main").getByRole("link", { name: "Atendimentos" });
		const list = page.getByRole("heading", { name: "Atendimentos", level: 1 });

		await openNewAppointment(page, SLUG);
		await amountField(page).fill("55");
		await backLink.click();
		await expect
			.poll(() => questions)
			.toEqual(["Descartar as alterações deste formulário?"]);
		// Refused: still on the form, with what was typed (the field wrote it out in full).
		await expect(amountField(page)).toHaveValue("55,00");
		await expect(page.getByRole("heading", { name: "Novo atendimento" })).toBeVisible();

		answer = true;
		await backLink.click();
		await expect(list).toBeVisible();
		expect(questions).toHaveLength(2);

		await openNewAppointment(page, SLUG);
		await backLink.click();
		await expect(list).toBeVisible();
		expect(questions).toHaveLength(2);
	});
});

test.describe("deleting", () => {
	const blocked = (page: Page) =>
		page.getByRole("dialog", { name: "Este atendimento não pode ser excluído" });

	test("an appointment with a receipt and a follow-up says why it cannot be deleted", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Preso");
		await createAppointment(page, SLUG, patient, { amount: "100" });
		await receiveOnAppointmentPage(page, { amount: "40" });

		await page.getByRole("button", { name: "Excluir", exact: true }).click();
		await expect(blocked(page)).toContainText(
			"Ele tem 1 recebimento. Exclua-o antes, ou edite o atendimento.",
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
			"Ele tem 1 recebimento e 1 retorno. Exclua-os antes, ou edite o atendimento.",
		);
	});

	test("an appointment with nothing linked is deleted after a confirmation", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Apagado");
		await createAppointment(page, SLUG, patient, { amount: "100" });
		await page.getByRole("button", { name: "Excluir", exact: true }).click();
		const confirmation = page.getByRole("dialog", { name: "Excluir atendimento?" });
		await expect(confirmation).toContainText(
			/, 15\/03\/2027, R\$\s[\d.,]+\. A exclusão não pode ser desfeita\./,
		);
		const confirm = confirmation.getByRole("button", { name: "Excluir" });
		await expectDanger(confirm);
		await confirm.click();

		await expect(page.getByText("Atendimento excluído.")).toBeVisible();
		await expect(
			page.getByRole("heading", { name: "Atendimentos", level: 1 }),
		).toBeVisible();
		await page.getByLabel("Filtrar por paciente").fill(patient);
		await expect(page.getByText("Nenhum atendimento com esses filtros.")).toBeVisible();
	});
});
