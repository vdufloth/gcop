import type { Locator, Page } from "@playwright/test";
import { share } from "../model/calculator.ts";
import { brDate, brl } from "../model/money.ts";
import {
	createAppointment,
	expectStatus,
	fillAppointment,
	fillReceipt,
	interactive,
	openReady,
	receiptDialog,
	receiveOnAppointmentPage,
	saveAppointmentForm,
} from "../support/appointment-screens.ts";
import {
	CASH_APPOINTMENTS,
	CASH_MONTH,
	CASH_REVENUE,
	LONG_APPOINTMENTS,
	LONG_MONTH,
	type SeededAppointment,
	type SeededReceipt,
	WIDE_MONTH,
	WIDE_PATIENT,
} from "../support/appointment-workshop-data.ts";
import { expect, test } from "../support/fixtures.ts";
import {
	expectDanger,
	expectTableFits,
	figureOf,
	notices,
	showMore,
	tableRows,
	uniqueName,
} from "../support/screen.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * Receipts: the month list with its totals, and registering, editing and
 * deleting one. Tests that write work in March 2027 ("today") with a patient
 * of their own; the list totals are read from June 2026, which only the seed
 * wrote.
 */

const SLUG = WORKSHOPS.receipts.slug;
const CONFLICT =
	"Este registro foi alterado em outra tela. Recarregue para ver a versão atual.";
const RATE_BPS = { A: 4000, B: 2500 };

interface Figures {
	amount: number;
	commission: number;
}

/** Amount and commission of a seeded receipt, from the terms of its source. */
function figuresOf(
	appointment: Pick<SeededAppointment, "partner">,
	receipt: SeededReceipt,
): Figures {
	const rate = appointment.partner ? RATE_BPS[appointment.partner] : 0;
	return { amount: receipt.amount, commission: share(receipt.amount, rate) };
}

/**
 * Checks a row's commission: a line on a phone's card, a column in the table of
 * wider screens.
 */
async function expectFigures(row: Locator, figures: Figures, isPhone: boolean) {
	if (isPhone) {
		await expect(row).toContainText(`Comissão ${brl(figures.commission)}`);
		return;
	}
	const cells = row.getByRole("cell");
	await expect(cells.nth(4)).toHaveText(brl(figures.amount));
	await expect(cells.nth(5)).toHaveText(brl(figures.commission));
}

function totalOf(figures: Figures[]): Figures {
	const total = { amount: 0, commission: 0 };
	for (const each of figures) {
		total.amount += each.amount;
		total.commission += each.commission;
	}
	return total;
}

/**
 * The receipt rows of the month list: the cards of a phone (the totals per
 * payment method are a list too) or the rows of the table.
 */
function receiptRows(page: Page): Locator {
	const cards = page.getByRole("main").getByRole("listitem");
	return cards.filter({ hasText: "Comissão R$" }).or(tableRows(page));
}

async function expectTotals(
	page: Page,
	total: Figures,
	counted: string,
): Promise<void> {
	await expect(page.getByText(counted)).toBeVisible();
	await expect(figureOf(page, "Recebido")).toHaveText(brl(total.amount));
	await expect(figureOf(page, "Comissão")).toHaveText(brl(total.commission));
}

/** Registers a receipt from the month list, choosing the appointment by its patient. */
async function registerFromList(
	page: Page,
	patient: string,
	fields: { amount: string; date: string },
): Promise<void> {
	await page.getByRole("button", { name: "Registrar recebimento" }).click();
	const dialog = receiptDialog(page);
	await dialog.getByLabel("Atendimento").fill(patient);
	await dialog.getByRole("option", { name: new RegExp(patient) }).click();
	await fillReceipt(dialog, fields);
	await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
	await expect(dialog).toBeHidden();
}

test.describe("month list", () => {
	const [twoReceipts, single] = CASH_APPOINTMENTS;
	const rowsOfMonth = [
		...CASH_APPOINTMENTS.flatMap((appointment) =>
			appointment.receipts.map((receipt) => ({
				who: appointment.patient,
				receipt,
				figures: figuresOf(appointment, receipt),
			})),
		),
		{
			who: "Prefeitura Exemplo",
			receipt: CASH_REVENUE.receipt,
			figures: figuresOf(CASH_REVENUE, CASH_REVENUE.receipt),
		},
	];
	const all = rowsOfMonth.map((row) => row.figures);

	test.beforeEach(async ({ page }) => {
		await openReady(page, `/${SLUG}/recebimentos?month=${CASH_MONTH}`, "Recebimentos");
	});

	test("lists each receipt with its commission, and the totals @phone", async ({
		page,
		isPhone,
	}) => {
		// 200,05 → 80,02; 299,95 → 119,98; 100,00 → 25,00; 333,33 → 0. Rounded
		// receipt by receipt.
		expect(totalOf(all)).toEqual({
			amount: 93333,
			commission: 22500,
		});
		await expectTotals(page, totalOf(all), "4 recebimentos no mês");
		await expect(receiptRows(page)).toHaveCount(4);
		for (const { who, receipt, figures } of rowsOfMonth) {
			const row = receiptRows(page).filter({ hasText: brDate(receipt.date) });
			await expect(row).toContainText(who);
			await expect(row).toContainText(receipt.method ?? "Forma não informada");
			await expectFigures(row, figures, isPhone);
			await expect(row).toContainText(brl(receipt.amount));
		}
	});

	test("totals each payment method, largest first", async ({ page }) => {
		const methods = page.getByRole("region", { name: "Por forma de pagamento" });
		await expect(methods.getByRole("listitem")).toHaveText([
			"Forma não informada (1)R$ 333,33",
			"Pix (2)R$ 300,05",
			"Dinheiro (1)R$ 299,95",
		]);
	});

	test("the payment method filter goes by name, whatever each one brought in", async ({
		page,
	}) => {
		// Pix brought in more than Dinheiro, and the unnamed one more than both.
		const method = page.getByLabel("Filtrar por forma de pagamento");
		await expect(method.getByRole("option")).toHaveText([
			"Todas as formas de pagamento",
			"Dinheiro",
			"Pix",
			"Forma não informada",
		]);
	});

	test("filters by name, by payment method and by source, with the totals of what is listed", async ({
		page,
	}) => {
		await page.getByLabel("Filtrar por paciente ou pagador").fill("caixa dois");
		const ofSingle = [figuresOf(single, single.receipts[0])];
		await expectTotals(page, totalOf(ofSingle), "1 recebimento no filtro");
		await expect(receiptRows(page)).toHaveCount(1);
		expect(page.url()).not.toMatch(/caixa/i);

		await page.getByLabel("Filtrar por paciente ou pagador").fill("");
		const method = page.getByLabel("Filtrar por forma de pagamento");
		await method.selectOption({ label: "Pix" });
		const byPix = [
			figuresOf(twoReceipts, twoReceipts.receipts[0]),
			figuresOf(single, single.receipts[0]),
		];
		await expectTotals(page, totalOf(byPix), "2 recebimentos no filtro");

		await method.selectOption({ label: "Forma não informada" });
		const unnamed = [figuresOf(CASH_REVENUE, CASH_REVENUE.receipt)];
		await expectTotals(page, totalOf(unnamed), "1 recebimento no filtro");
		await expect(receiptRows(page)).toContainText("Prefeitura Exemplo");

		await method.selectOption({ label: "Todas as formas de pagamento" });
		const source = page.getByLabel("Filtrar por origem");
		await source.selectOption({ label: "Outras receitas" });
		await expectTotals(page, totalOf(unnamed), "1 recebimento no filtro");
		await expect(page).toHaveURL(/source=other/);
		await source.selectOption({ label: "Atendimentos" });
		await expect(page.getByText("3 recebimentos no filtro")).toBeVisible();

		// A link saved when the filter had another name still opens filtered.
		await page.goto(page.url().replace("source=appointment", "source=entry"));
		await expect(page.getByText("3 recebimentos no filtro")).toBeVisible();
	});

	test("from `md` on, the list is a table with one figure per column", async ({
		page,
	}) => {
		await expect(
			page.getByRole("table", { name: "Recebimentos" }).getByRole("columnheader"),
		).toHaveText([
			"Data",
			"Paciente / pagador",
			"Procedimento / descrição",
			"Forma de pagamento",
			"Valor",
			"Comissão",
			"Ações",
		]);
		const row = receiptRows(page).filter({ hasText: "15/06/2026" });
		await expect(row.getByRole("cell").nth(2)).toHaveText("Horas de junho");
		await expect(row.getByRole("cell").nth(3)).toHaveText("Forma não informada");
		// Other revenue has no page: nothing in its row leads anywhere.
		await expect(row.getByRole("link")).toHaveCount(0);
		// A click on the row (not on its buttons) opens the appointment it pays.
		await receiptRows(page)
			.filter({ hasText: "10/06/2026" })
			.getByRole("cell")
			.nth(3)
			.click();
		await expectStatus(page, "Pago");
	});

	test("links to the month's summary, where the net profit is", async ({ page }) => {
		const link = page.getByRole("link", { name: "Resumo do mês" });
		await expect(link).toHaveAttribute("href", `/${SLUG}/resumo/${CASH_MONTH}`);
	});
});

/** The March list narrowed to one patient's receipts. */
async function openOwnReceipts(page: Page, patient: string, month = ""): Promise<void> {
	const search = month ? `?month=${month}` : "";
	await openReady(page, `/${SLUG}/recebimentos${search}`, "Recebimentos");
	await page.getByLabel("Filtrar por paciente ou pagador").fill(patient);
}

test.describe("registering", () => {
	test("from the home shortcut: picks an open appointment, suggests its balance and today", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Atalho");
		await createAppointment(page, SLUG, patient, {
			amount: "400",
			partner: "Parceira A",
			invoice: true,
		});

		await openReady(page, `/${SLUG}`, "Início");
		await page.getByRole("link", { name: "Registrar recebimento" }).click();
		const dialog = receiptDialog(page);
		await dialog.getByLabel("Atendimento").fill(patient);
		const option = dialog.getByRole("option", { name: patient });
		await expect(option).toContainText("15/03/2027 · saldo R$ 400,00");
		await option.click();
		await expect(dialog.getByLabel("Valor", { exact: true })).toHaveValue("400,00");
		await expect(dialog.getByLabel("Data")).toHaveValue("2027-03-15");

		await fillReceipt(dialog, { amount: "150", method: "Pix", notes: "Sinal." });
		await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
		await expect(page.getByText("Recebimento registrado.")).toBeVisible();
		await expect(dialog).toBeHidden();
		// The shortcut's mark leaves the address: a reload must not open the dialog again.
		await expect(page).not.toHaveURL(/new=/);

		await page.getByLabel("Filtrar por paciente ou pagador").fill(patient);
		// 150,00 under Parceira A: 60,00 of commission.
		const expected: Figures = {
			amount: 15000,
			commission: 6000,
		};
		await expectTotals(page, expected, "1 recebimento no filtro");
		await expectFigures(receiptRows(page), expected, false);
		await expect(receiptRows(page)).toContainText("Sinal.");

		// The payment method is remembered on this device for the next receipt.
		await page.getByRole("button", { name: "Registrar recebimento" }).click();
		await expect(receiptDialog(page).getByLabel("Forma de pagamento")).toHaveValue(
			/.+/,
		);
		await dialog.getByLabel("Atendimento").fill(patient);
		await expect(dialog.getByRole("option", { name: patient })).toContainText(
			"saldo R$ 250,00",
		);
	});

	test("a partial and then a full receipt move the appointment from Em aberto to Parcial to Pago @webkit", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Parcelas");
		await createAppointment(page, SLUG, patient, { amount: "400" });
		await expectStatus(page, "Em aberto");

		await receiveOnAppointmentPage(page, { amount: "150", method: "Pix" });
		await expectStatus(page, "Parcial");
		await expect(figureOf(page, "Recebido")).toHaveText("R$ 150,00");
		await expect(figureOf(page, "Em aberto")).toHaveText("R$ 250,00");

		// The dialog now suggests what is left.
		await page.getByRole("button", { name: "Registrar recebimento" }).click();
		const dialog = receiptDialog(page);
		await expect(dialog).toContainText("saldo R$ 250,00");
		await expect(dialog.getByLabel("Valor", { exact: true })).toHaveValue("250,00");
		await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
		await expect(dialog).toBeHidden();
		await expectStatus(page, "Pago");
		await expect(figureOf(page, "Recebido")).toHaveText("R$ 400,00");
		await expect(figureOf(page, "Em aberto")).toHaveText("R$ 0,00");
		await expect(page.getByRole("button", { name: /^Editar recebimento/ })).toHaveCount(
			2,
		);
	});

	test("an amount above the balance is saved only after a second confirmation", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Sobra");
		await createAppointment(page, SLUG, patient, { amount: "100" });
		await page.getByRole("button", { name: "Registrar recebimento" }).click();
		const dialog = receiptDialog(page);
		await fillReceipt(dialog, { amount: "130" });
		await expect(dialog.getByRole("alert")).toContainText(
			"O valor passa do saldo do atendimento (R$ 100,00). Serão R$ 30,00 recebidos a mais.",
		);
		await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
		// The first save only asks.
		await dialog.getByRole("button", { name: "Salvar mesmo assim" }).click();
		await expect(dialog).toBeHidden();

		await expectStatus(page, "Pago");
		await expect(figureOf(page, "Recebido")).toHaveText("R$ 130,00");
		await expect(figureOf(page, "Em aberto")).toHaveText("R$ 0,00");
		await expect(page.getByText("pago a mais R$ 30,00")).toBeVisible();
	});

	test("a receipt dated in another month is listed in the month the money came in", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Adiantado");
		await createAppointment(page, SLUG, patient, { amount: "200" });
		await receiveOnAppointmentPage(page, { amount: "80", date: "2027-02-10" });

		await openOwnReceipts(page, patient, "2027-02");
		await expect(page.getByText("1 recebimento no filtro")).toBeVisible();
		// The row says when it came in and which appointment it pays.
		await expect(receiptRows(page)).toContainText("10/02/2027");
		await expect(figureOf(page, "Recebido")).toHaveText("R$ 80,00");

		await openOwnReceipts(page, patient);
		await expect(page.getByText("Nenhum recebimento com esses filtros.")).toBeVisible();
	});

	test("a receipt of another month says which, and “Ver o mês” opens it", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Outro Mês");
		await createAppointment(page, SLUG, patient, { amount: "200" });
		await openReady(page, `/${SLUG}/recebimentos`, "Recebimentos");
		await page.getByLabel("Filtrar por paciente ou pagador").fill("Outra pessoa");
		await registerFromList(page, patient, { amount: "80", date: "2027-02-10" });
		const notice = notices(page).filter({
			hasText: "Recebimento registrado em fevereiro de 2027.",
		});
		await notice.getByRole("button", { name: "Ver o mês" }).click();
		await expect(page).toHaveURL(/month=2027-02/);
		// The name typed before must not hide it.
		await expect(receiptRows(page).filter({ hasText: patient })).toHaveCount(1);

		// In the month on the screen there is nothing to say.
		await registerFromList(page, patient, { amount: "20", date: "2027-02-11" });
		await expect(
			page.getByText("Recebimento registrado.", { exact: true }),
		).toBeVisible();
	});

	test("the same request sent again answers the same receipt and writes nothing", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Repetido");
		await createAppointment(page, SLUG, patient, { amount: "200" });
		await page.getByRole("button", { name: "Registrar recebimento" }).click();
		const dialog = receiptDialog(page);
		await fillReceipt(dialog, { amount: "80" });
		// The dialog sends the id it made when it opened; the write is this POST.
		const sent = page.waitForRequest(
			(request) => request.method() === "POST" && request.url().includes("/_serverFn/"),
		);
		await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
		const create = await sent;
		await expect(dialog).toBeHidden();
		const again = await page.request.post(create.url(), {
			headers: await create.allHeaders(),
			data: create.postDataBuffer() ?? undefined,
		});
		expect(again.status()).toBe(200);

		await page.reload();
		await expect(page.getByRole("button", { name: /^Editar recebimento/ })).toHaveCount(
			1,
		);
		await expect(figureOf(page, "Recebido")).toHaveText("R$ 80,00");
	});

	test("closing after “Outra receita” gives the focus back to the button @phone", async ({
		page,
	}) => {
		await openReady(page, `/${SLUG}/recebimentos`, "Recebimentos");
		const open = page.getByRole("button", { name: "Registrar recebimento" });
		await open.click();
		const dialog = receiptDialog(page);
		await dialog.getByRole("button", { name: "Outra receita", exact: true }).click();
		await interactive(dialog.getByLabel("Pagador"));
		await dialog.getByRole("button", { name: "Cancelar" }).click();
		await expect(dialog).toBeHidden();
		await expect(open).toBeFocused();
		// There and back again.
		await open.click();
		await dialog.getByRole("button", { name: "Outra receita", exact: true }).click();
		await interactive(dialog.getByLabel("Pagador"));
		await dialog.getByRole("button", { name: "Atendimento", exact: true }).click();
		await interactive(dialog.getByLabel("Atendimento"));
		await dialog.getByRole("button", { name: "Cancelar" }).click();
		await expect(dialog).toBeHidden();
		await expect(open).toBeFocused();
	});
});

test.describe("changing", () => {
	test("two tabs on the same receipt: the second save is refused and can reload", async ({
		page,
		context,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Abas");
		await createAppointment(page, SLUG, patient, { amount: "200" });
		await receiveOnAppointmentPage(page, { amount: "80" });
		const edit = { name: /^Editar recebimento/ };
		await page.getByRole("button", edit).click();
		const dialog = receiptDialog(page, "Editar recebimento");

		const otherTab = await context.newPage();
		await otherTab.goto(page.url());
		await otherTab.getByRole("button", edit).click();
		const otherDialog = receiptDialog(otherTab, "Editar recebimento");
		await fillReceipt(otherDialog, { amount: "90" });
		await otherDialog.getByRole("button", { name: "Salvar", exact: true }).click();
		await expect(otherDialog).toBeHidden();
		await otherTab.close();

		await fillReceipt(dialog, { amount: "70" });
		await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
		const refusal = dialog.getByRole("alert").filter({ hasText: CONFLICT });
		await refusal.getByRole("button", { name: "Recarregar" }).click();
		await expect(dialog).toBeHidden();
		await expect(figureOf(page, "Recebido")).toHaveText("R$ 90,00");
		await page.getByRole("button", edit).click();
		await expect(dialog.getByLabel("Valor", { exact: true })).toHaveValue("90,00");
	});

	test("an edited receipt keeps the terms it froze, whatever the appointment says now", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Termos");
		await createAppointment(page, SLUG, patient, {
			amount: "400",
			partner: "Parceira A",
		});
		await receiveOnAppointmentPage(page, { amount: "100", method: "Pix" });
		await expect(page.getByText("Comissão R$ 40,00", { exact: true })).toBeVisible();

		// The appointment moves to Parceira B.
		await page.getByRole("link", { name: "Editar" }).click();
		const save = page.getByRole("button", { name: "Salvar", exact: true });
		await interactive(save);
		await fillAppointment(page, { partner: "Parceira B" });
		await saveAppointmentForm(page, patient);

		await page
			.getByRole("button", { name: "Editar recebimento de R$ 100,00 em 15/03/2027" })
			.click();
		const dialog = receiptDialog(page, "Editar recebimento");
		// Its own amount goes back into the balance while it is edited.
		await expect(dialog).toContainText("saldo R$ 400,00");
		await expect(dialog.getByLabel("Valor", { exact: true })).toHaveValue("100,00");
		await fillReceipt(dialog, { amount: "200", method: "Dinheiro" });
		await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
		await expect(page.getByText("Recebimento salvo.")).toBeVisible();

		// Still 40%.
		await expect(page.getByText("15/03/2027 · Dinheiro")).toBeVisible();
		await expect(page.getByText("Comissão R$ 80,00", { exact: true })).toBeVisible();
		await expect(figureOf(page, "Em aberto")).toHaveText("R$ 200,00");
	});

	test("deleting a receipt gives the balance back to the appointment", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Estorno");
		await createAppointment(page, SLUG, patient, { amount: "300" });
		await receiveOnAppointmentPage(page, { amount: "120" });
		await expectStatus(page, "Parcial");

		await page
			.getByRole("button", { name: "Excluir recebimento de R$ 120,00 em 15/03/2027" })
			.click();
		const confirmation = page.getByRole("dialog", { name: "Excluir recebimento?" });
		await expect(confirmation).toContainText(
			`R$ 120,00 de ${patient}, em 15/03/2027. O saldo do atendimento volta a subir nesse valor.`,
		);
		const remove = confirmation.getByRole("button", { name: "Excluir" });
		await expectDanger(remove);
		await remove.click();
		await expect(page.getByText("Recebimento excluído.")).toBeVisible();

		await expectStatus(page, "Em aberto");
		await expect(figureOf(page, "Recebido")).toHaveText("R$ 0,00");
		await expect(figureOf(page, "Em aberto")).toHaveText("R$ 300,00");
		await expect(page.getByText("Nenhum recebimento registrado.")).toBeVisible();
	});

	test("a receipt can be edited from the month list", async ({ page }, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Lista");
		await createAppointment(page, SLUG, patient, { amount: "90" });
		await receiveOnAppointmentPage(page, { amount: "50" });
		await openOwnReceipts(page, patient);
		await receiptRows(page)
			.getByRole("button", { name: /^Editar recebimento/ })
			.click();
		const dialog = receiptDialog(page, "Editar recebimento");
		await expect(dialog).toContainText(`${patient} · 15/03/2027 · saldo R$ 90,00`);
		await fillReceipt(dialog, { amount: "90" });
		await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
		await expect(dialog).toBeHidden();
		await expect(figureOf(page, "Recebido")).toHaveText("R$ 90,00");
		// The row links to the appointment it pays.
		await receiptRows(page).getByRole("link", { name: patient }).click();
		await expectStatus(page, "Pago");
	});
});

test("a long month shows its first 50 receipts and the rest on “Mostrar mais” @phone", async ({
	page,
}) => {
	const total = LONG_APPOINTMENTS.length;
	expect(total).toBeGreaterThan(50);
	await openReady(page, `/${SLUG}/recebimentos?month=${LONG_MONTH}`, "Recebimentos");
	await expect(page.getByText(`${total} recebimentos no mês`)).toBeVisible();
	await expect(receiptRows(page)).toHaveCount(50);
	await expect(page.getByText(`Mostrando 50 de ${total} recebimentos.`)).toBeVisible();
	await showMore(page);
	await expect(receiptRows(page)).toHaveCount(total);
	await expect(page.getByRole("button", { name: "Mostrar mais" })).toHaveCount(0);
});

test("the last “Mostrar mais” goes away and the focus is on a new row @phone", async ({
	page,
}) => {
	await openReady(page, `/${SLUG}/recebimentos?month=${LONG_MONTH}`, "Recebimentos");
	const more = page.getByRole("button", { name: "Mostrar mais" });
	await more.evaluate((button: HTMLElement) => {
		button.focus({ preventScroll: true });
		button.click();
	});
	await expect(more).toHaveCount(0);
	await expect(receiptRows(page).nth(50)).toBeFocused();
});

test("the table holds its widest rows whole, buttons included, at 1024 and 1280 px", async ({
	page,
}) => {
	for (const width of [1024, 1280]) {
		await page.setViewportSize({ width, height: 900 });
		await openReady(page, `/${SLUG}/recebimentos?month=${WIDE_MONTH}`, "Recebimentos");
		await expect(receiptRows(page).filter({ hasText: WIDE_PATIENT })).toHaveCount(2);
		await expectTableFits(page.getByRole("table", { name: "Recebimentos" }));
		for (const action of ["Editar", "Excluir"]) {
			const button = receiptRows(page)
				.first()
				.getByRole("button", { name: new RegExp(`^${action} recebimento`) });
			await button.scrollIntoViewIfNeeded();
			await expect(button).toBeInViewport({ ratio: 1 });
		}
	}
});
