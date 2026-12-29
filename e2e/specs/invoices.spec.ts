import type { Locator, Page } from "@playwright/test";
import {
	invoicesOf,
	invoiceTax,
	monthSummary,
	pendingInvoices,
} from "../model/calculator.ts";
import { CLINIC, CURRENT_MONTH, OTHER_REVENUES, PAYER } from "../model/dataset.ts";
import { brDate, brl } from "../model/money.ts";
import {
	createAppointment,
	fillAppointment,
	interactive,
	openNewAppointment,
	pickNewPatient,
	receiptDialog,
	saveAppointmentForm,
} from "../support/appointment-screens.ts";
import { PENDING_APPOINTMENTS } from "../support/appointment-workshop-data.ts";
import { expect, test } from "../support/fixtures.ts";
import {
	expectDanger,
	figureOf,
	notices,
	openScreen,
	scrollTo,
	sectionOf,
	showMore,
	uniqueName,
} from "../support/screen.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * Invoices ("notas fiscais"): registered with what they are for or later, the
 * list of what is still to be issued, and the figures that come from them. The
 * lists of "exemplo" are only read; the tests that write have records of their
 * own in the workshop.
 */

const SLUG = WORKSHOPS.invoices.slug;

const rowsOf = (section: Locator) => section.getByRole("listitem");

async function openInvoices(page: Page, slug: string, month?: string) {
	const query = month ? `?month=${month}` : "";
	await openScreen(page, `/${slug}/notas-fiscais${query}`, "Notas fiscais");
}

/** On a phone "Notas a emitir" starts folded: opens it when there is more. */
async function showAllPending(page: Page) {
	const all = page.getByRole("button", { name: /^Ver todas/ });
	if (!(await all.isVisible())) return;
	await all.click();
	// It takes the focus to the first new row a moment later: a key pressed
	// before that would land there.
	await expect(rowsOf(sectionOf(page, "Notas a emitir")).nth(3)).toBeFocused();
}

/** The invoices on an appointment's page. */
const appointmentInvoices = (page: Page) => sectionOf(page, "Notas fiscais");

function pendingRow(page: Page, who: string): Locator {
	return rowsOf(sectionOf(page, "Notas a emitir")).filter({ hasText: who });
}

test.describe("the screen, on the read-only clinic", () => {
	test("lists what is still to be issued, the oldest first @phone", async ({
		page,
	}) => {
		await openInvoices(page, CLINIC.slug);
		await showAllPending(page);
		const expected = pendingInvoices();
		const rows = rowsOf(sectionOf(page, "Notas a emitir"));
		await expect(rows).toHaveCount(expected.length);
		for (const [index, { key, date, amount, missing }] of expected.entries()) {
			await expect(rows.nth(index)).toContainText(brDate(date));
			await expect(rows.nth(index)).toContainText(brl(missing));
			const partly = rows.nth(index).getByText(`falta emitir de ${brl(amount)}`);
			await expect(partly).toHaveCount(missing < amount ? 1 : 0);
			// Only money still to arrive has a date that is a forecast.
			const forecast = rows.nth(index).getByText(`Previsto para ${brDate(date)}`);
			const revenue = OTHER_REVENUES.find((each) => each.key === key);
			await expect(forecast).toHaveCount(revenue?.date === null ? 1 : 0);
		}
	});

	test("lists the month's invoices with their tax, and the totals @phone", async ({
		page,
	}) => {
		await openInvoices(page, CLINIC.slug);
		const month = monthSummary(CURRENT_MONTH);
		await expect(figureOf(page, "Faturamento")).toHaveText(brl(month.revenue));
		await expect(figureOf(page, "Imposto")).toHaveText(brl(month.tax));
		const invoices = invoicesOf(CURRENT_MONTH);
		const rows = rowsOf(sectionOf(page, "Emitidas em março de 2027"));
		await expect(rows).toHaveCount(invoices.length);
		for (const [index, invoice] of invoices.entries()) {
			const row = rows.nth(index);
			await expect(row).toContainText(`Emitida em ${brDate(invoice.issued)}`);
			await expect(row).toContainText(brl(invoice.amount));
			await expect(row).toContainText(`Imposto ${brl(invoiceTax(invoice))}`);
			await expect(row).toContainText(PAYER);
			const what = OTHER_REVENUES.find(({ key }) => key === invoice.of);
			await expect(row).toContainText(what?.description ?? "");
			if (invoice.number) await expect(row).toContainText(`nº ${invoice.number}`);
		}
	});
});

test.describe("together with the appointment", () => {
	test("ticking the switch is enough: issued today, for the whole value @phone", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Nota");
		await openNewAppointment(page, SLUG);
		await pickNewPatient(page, patient);
		await fillAppointment(page, { amount: "250", invoice: true });
		const line = page.getByRole("region", { name: "Nota fiscal", exact: true });
		await expect(line).toContainText("Emitida hoje · R$ 250,00");
		// Untouched, it follows the value.
		await fillAppointment(page, { amount: "300" });
		await expect(line).toContainText("Emitida hoje · R$ 300,00");
		await saveAppointmentForm(page, patient);

		const rows = rowsOf(appointmentInvoices(page));
		await expect(rows).toHaveCount(1);
		await expect(rows).toContainText("Emitida em 15/03/2027");
		await expect(rows).toContainText("R$ 300,00");
		await expect(rows).toContainText("Imposto R$ 18,00");
		await expect(appointmentInvoices(page)).not.toContainText("Falta emitir");
	});

	test("“NF a emitir” beside the status leads to the invoices, and goes with the last one @phone", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Selo");
		await createAppointment(page, SLUG, patient, {
			amount: "180",
			invoice: true,
			issued: false,
		});
		const address = page.url();
		const badge = page.getByRole("link", { name: "NF a emitir" });
		await badge.click();
		const section = appointmentInvoices(page);
		await expect(section).toBeFocused();
		await expect(
			section.getByRole("button", { name: /^Emitida hoje/ }),
		).toBeInViewport();
		// No step of its own for "back".
		expect(page.url()).toBe(address);

		await section.getByRole("button", { name: /^Emitida hoje/ }).click();
		await expect(rowsOf(section)).toHaveCount(1);
		await expect(badge).toHaveCount(0);
	});

	test("the date, the amount and the number can be changed on the way", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Parcela");
		await openNewAppointment(page, SLUG);
		await pickNewPatient(page, patient);
		await fillAppointment(page, { amount: "300", invoice: true });
		await page.getByRole("button", { name: "Mudar dados da nota" }).click();
		const amount = page.getByLabel("Valor da nota");
		await expect(amount).toHaveValue("300,00");
		// Typed key by key: the field keeps the focus and what was typed.
		await amount.clear();
		await amount.pressSequentially("100");
		await page.getByLabel("Emitida em").fill("2027-03-01");
		await page.getByLabel("Número (opcional)").fill("55");
		await expect(page.getByLabel("Alíquota do imposto")).toHaveValue("6");
		await page.getByLabel("Alíquota do imposto").fill("9");
		await expect(amount).toHaveValue("100,00");
		await saveAppointmentForm(page, patient);

		await expect(rowsOf(appointmentInvoices(page))).toContainText(
			"Emitida em 01/03/2027 · nº 55",
		);
		await expect(appointmentInvoices(page)).toContainText("Imposto R$ 9,00");
		await expect(appointmentInvoices(page)).toContainText("Falta emitir R$ 200,00.");
	});

	test("a double tap issues one invoice, not the next patient's too @phone", async ({
		page,
	}, testInfo) => {
		for (const name of ["Paciente Toque A", "Paciente Toque B"]) {
			await createAppointment(page, SLUG, uniqueName(testInfo, name), {
				amount: "180",
				invoice: true,
				issued: false,
			});
		}
		await openInvoices(page, SLUG);
		const rows = rowsOf(sectionOf(page, "Notas a emitir"));
		const first = rows.first();
		const who = await first.getByRole("link").innerText();
		const next = await rows.nth(1).getByRole("link").innerText();
		const button = first.getByRole("button", { name: /^Emitida hoje/ });
		await button.click();
		await expect(rows.filter({ hasText: who })).toHaveCount(0);
		await expect(first).toContainText(next);
		// The next row is where the finger still is.
		await expect(button).toBeDisabled();
		await expect(button).toBeEnabled();
		await expect(first).toContainText(next);
	});

	test("an invoice above the value or of years ago asks first", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Engano");
		await openNewAppointment(page, SLUG);
		await pickNewPatient(page, patient);
		await fillAppointment(page, { amount: "250", invoice: true });
		await page.getByRole("button", { name: "Mudar dados da nota" }).click();
		await expect(page.getByLabel("Emitida em")).toBeFocused();
		await page.getByLabel("Valor da nota").fill("2500");
		await page.getByLabel("Emitida em").fill("2017-03-15");
		const warning = page.getByRole("alert").filter({ hasText: "nota" });
		await expect(warning).toContainText("A nota passa do valor em R$ 2.250,00.");
		await expect(warning).toContainText("A data da nota, 15/03/2017,");
		await page.getByRole("button", { name: "Salvar", exact: true }).click();
		await expect(
			page.getByRole("button", { name: "Salvar mesmo assim" }),
		).toBeVisible();
	});

	test("a second tab that still shows it does not issue it twice", async ({
		page,
		context,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Duas Abas");
		await createAppointment(page, SLUG, patient, {
			amount: "180",
			invoice: true,
			issued: false,
		});
		const appointmentUrl = page.url();
		const other = await context.newPage();
		await openInvoices(page, SLUG);
		await openInvoices(other, SLUG);
		const issue = { name: /^Emitida hoje/ };
		await pendingRow(page, patient).getByRole("button", issue).click();
		await expect(pendingRow(page, patient)).toHaveCount(0);
		await pendingRow(other, patient).getByRole("button", issue).click();
		await expect(other.getByText(/O que falta emitir mudou/)).toBeVisible();
		await expect(pendingRow(other, patient)).toHaveCount(0);
		await other.close();

		await page.goto(appointmentUrl);
		await expect(rowsOf(appointmentInvoices(page))).toHaveCount(1);
	});

	test("not issued yet waits in the list, and one tap issues it, with a way back", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Pendente");
		await createAppointment(page, SLUG, patient, {
			amount: "180",
			invoice: true,
			issued: false,
		});
		await expect(appointmentInvoices(page)).toContainText("Falta emitir R$ 180,00.");

		await openInvoices(page, SLUG);
		const waiting = pendingRow(page, patient);
		await waiting.getByRole("button", { name: /^Emitida hoje/ }).click();
		await expect(waiting).toHaveCount(0);
		const issued = rowsOf(sectionOf(page, "Emitidas em março de 2027")).filter({
			hasText: patient,
		});
		await expect(issued).toContainText("Emitida em 15/03/2027");

		await page.getByRole("button", { name: "Desfazer" }).click();
		await expect(waiting).toBeVisible();
		await expect(issued).toHaveCount(0);
		// "Desfazer" went away with its notice: the focus is on what came back.
		await expect(waiting).toBeFocused();
	});

	test("once an invoice is edited or deleted, its “Desfazer” is gone, and only its", async ({
		page,
	}, testInfo) => {
		const name = uniqueName(testInfo, "Paciente Aviso");
		const patients = [`${name} Um`, `${name} Dois`];
		for (const patient of patients) {
			await createAppointment(page, SLUG, patient, {
				amount: "180",
				invoice: true,
				issued: false,
			});
		}
		const [first = "", second = ""] = patients;
		await openInvoices(page, SLUG);
		for (const patient of patients) {
			await pendingRow(page, patient)
				.getByRole("button", { name: /^Emitida hoje/ })
				.click();
			await expect(pendingRow(page, patient)).toHaveCount(0);
		}
		const issued = rowsOf(sectionOf(page, "Emitidas em março de 2027"));
		const undoOf = (patient: string) => notices(page).filter({ hasText: patient });
		await issued
			.filter({ hasText: first })
			.getByRole("button", { name: /^Excluir nota/ })
			.click();
		await page
			.getByRole("dialog", { name: "Excluir nota fiscal?" })
			.getByRole("button", { name: "Excluir", exact: true })
			.click();
		await expect(undoOf(second)).toBeVisible();
		await expect(undoOf(first)).toHaveCount(0);

		await issued
			.filter({ hasText: second })
			.getByRole("button", { name: /^Editar nota/ })
			.click();
		const edit = page.getByRole("dialog", { name: "Editar nota fiscal" });
		await edit.getByLabel("Valor da nota").fill("170");
		await edit.getByRole("button", { name: "Salvar", exact: true }).click();
		await expect(page.getByText("Nota fiscal salva.")).toBeVisible();
		await expect(page.getByRole("button", { name: "Desfazer" })).toHaveCount(0);
		await expect(issued.filter({ hasText: second })).toContainText("R$ 170,00");
	});

	test("“Desfazer” does not delete an invoice edited in another tab", async ({
		page,
		context,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Outra Aba");
		await createAppointment(page, SLUG, patient, {
			amount: "180",
			invoice: true,
			issued: false,
		});
		const other = await context.newPage();
		await openInvoices(page, SLUG);
		await openInvoices(other, SLUG);
		await pendingRow(page, patient)
			.getByRole("button", { name: /^Emitida hoje/ })
			.click();
		const undo = page.getByRole("button", { name: "Desfazer" });
		// The pointer on it keeps the notice up.
		await undo.hover();
		await other.reload();
		const issuedIn = (tab: Page) =>
			rowsOf(sectionOf(tab, "Emitidas em março de 2027")).filter({ hasText: patient });
		await issuedIn(other)
			.getByRole("button", { name: /^Editar nota/ })
			.click();
		const edit = other.getByRole("dialog", { name: "Editar nota fiscal" });
		await edit.getByLabel("Valor da nota").fill("170");
		await edit.getByRole("button", { name: "Salvar", exact: true }).click();
		await expect(edit).toBeHidden();
		await other.close();

		await undo.click();
		await expect(page.getByText(/alterado em outra tela/)).toBeVisible();
		await expect(issuedIn(page)).toContainText("R$ 170,00");
	});

	test("with the keyboard, “Emitida hoje” leaves the focus on the list @phone", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Teclado");
		await createAppointment(page, SLUG, patient, {
			amount: "180",
			invoice: true,
			issued: false,
		});
		await openInvoices(page, SLUG);
		await showAllPending(page);
		const waiting = pendingRow(page, patient);
		await waiting.getByRole("button", { name: /^Emitida hoje/ }).focus();
		await page.keyboard.press("Enter");
		await expect(waiting).toHaveCount(0);
		// The next row (not its button) or, with none left, the title.
		const section = sectionOf(page, "Notas a emitir");
		await expect(section.locator("li:focus, h2:focus")).toHaveCount(1);
	});

	test("an invoice moved to another month says which", async ({ page }, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Nota Antiga");
		await createAppointment(page, SLUG, patient, { amount: "70", invoice: true });
		await openInvoices(page, SLUG);
		const issued = rowsOf(sectionOf(page, "Emitidas em março de 2027")).filter({
			hasText: patient,
		});
		await issued.getByRole("button", { name: /^Editar nota/ }).click();
		const edit = page.getByRole("dialog", { name: "Editar nota fiscal" });
		await edit.getByLabel("Emitida em").fill("2027-02-20");
		await edit.getByRole("button", { name: "Salvar", exact: true }).click();
		await notices(page)
			.filter({ hasText: "Nota fiscal salva em fevereiro de 2027." })
			.getByRole("button", { name: "Ver o mês" })
			.click();
		const february = sectionOf(page, "Emitidas em fevereiro de 2027");
		await expect(rowsOf(february).filter({ hasText: patient })).toHaveCount(1);
	});
});

test.describe("on the appointment's page", () => {
	test("a nota is registered for what is missing, edited and deleted", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Notas");
		await createAppointment(page, SLUG, patient, {
			amount: "400",
			invoice: true,
			issued: false,
		});
		const section = appointmentInvoices(page);
		await section.getByRole("button", { name: "Registrar nota" }).click();
		const dialog = page.getByRole("dialog", { name: "Registrar nota fiscal" });
		await expect(dialog.getByLabel("Valor da nota")).toHaveValue("400,00");
		await dialog.getByLabel("Valor da nota").fill("150");
		await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
		await expect(section).toContainText("Falta emitir R$ 250,00.");

		await section.getByRole("button", { name: /^Editar nota/ }).click();
		const edit = page.getByRole("dialog", { name: "Editar nota fiscal" });
		await edit.getByLabel("Valor da nota").fill("450");
		await edit.getByRole("button", { name: "Salvar", exact: true }).click();
		await expect(section).toContainText(
			"As notas passam em R$ 50,00 do valor do atendimento.",
		);

		// With an invoice, the appointment stays; without it, it can go.
		const remove = page.getByRole("button", { name: "Excluir", exact: true });
		await remove.click();
		await expect(page.getByRole("dialog")).toContainText("Ele tem 1 nota fiscal.");
		await page.getByRole("button", { name: "Fechar" }).click();
		await section.getByRole("button", { name: /^Excluir nota/ }).click();
		const question = page.getByRole("dialog", { name: "Excluir nota fiscal?" });
		await expect(question).toContainText(
			`Nota de ${patient}, R$ 450,00, emitida em 15/03/2027.`,
		);
		const confirm = question.getByRole("button", { name: "Excluir", exact: true });
		await expectDanger(confirm);
		await confirm.click();
		await expect(section).toContainText("Nenhuma nota registrada.");
	});
});

test("“Outra data” opens the form with what is missing, to change the day", async ({
	page,
}, testInfo) => {
	const patient = uniqueName(testInfo, "Paciente Outra Data");
	await createAppointment(page, SLUG, patient, {
		amount: "180",
		invoice: true,
		issued: false,
	});
	await openInvoices(page, SLUG);
	const other = pendingRow(page, patient).getByRole("button", { name: /^Outra data/ });
	await expect(other).toHaveText("Outra data");
	await other.click();
	const dialog = page.getByRole("dialog", { name: "Registrar nota fiscal" });
	await expect(dialog.getByLabel("Valor da nota")).toHaveValue("180,00");
	await dialog.getByLabel("Emitida em").fill("2027-03-02");
	await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
	await expect(pendingRow(page, patient)).toHaveCount(0);
	const issued = rowsOf(sectionOf(page, "Emitidas em março de 2027"));
	await expect(issued.filter({ hasText: patient })).toContainText(
		"Emitida em 02/03/2027",
	);
});

test.describe("a long list to issue", () => {
	const LONG = WORKSHOPS.longLists.slug;
	const TOTAL = PENDING_APPOINTMENTS.length;
	const list = (page: Page) => sectionOf(page, "Notas a emitir");

	test("on a phone the menu's number leads to the first ones, with the month right below @phone-only", async ({
		page,
	}) => {
		await openScreen(page, `/${LONG}/pacientes`, "Pacientes");
		await page.getByRole("button", { name: /^Mais/ }).click();
		await page
			.getByRole("dialog", { name: "Mais" })
			.getByRole("link", { name: `Notas fiscais ${TOTAL} notas a emitir` })
			.click();
		await expect(list(page).getByText(`${TOTAL} notas, `)).toBeInViewport();
		await expect(rowsOf(list(page))).toHaveCount(3);
		await expect(rowsOf(list(page)).first()).toBeInViewport();
		const all = page.getByRole("button", { name: `Ver todas (${TOTAL})` });
		await expect(all).toHaveAttribute("aria-expanded", "false");
		// Folded, the list does not grow as it is scrolled by.
		await figureOf(page, "Faturamento").scrollIntoViewIfNeeded();
		await expect(rowsOf(list(page))).toHaveCount(3);

		await all.click();
		await expect(rowsOf(list(page)).nth(3)).toBeFocused();
		await expect(rowsOf(list(page))).toHaveCount(50);
		await showMore(page);
		await expect(rowsOf(list(page))).toHaveCount(TOTAL);

		const less = page.getByRole("button", { name: "Ver menos" });
		await less.click();
		await expect(rowsOf(list(page))).toHaveCount(3);
		await expect(all).toBeFocused();
		await expect(all).toBeInViewport();
	});

	test("back finds the list open and where it was, and another month keeps it @phone-only", async ({
		page,
	}) => {
		await openInvoices(page, LONG);
		await page.getByRole("button", { name: `Ver todas (${TOTAL})` }).click();
		const row = rowsOf(list(page)).nth(20);
		await scrollTo(page, row);
		const place = await page.evaluate(() => window.scrollY);
		expect(place).toBeGreaterThan(1000);
		await row.getByRole("link").click();
		await expect(page.getByRole("heading", { name: "Recebimentos" })).toBeVisible();
		await page.goBack();
		await expect(rowsOf(list(page))).toHaveCount(50);
		await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(place);

		await showMore(page);
		await expect(rowsOf(list(page))).toHaveCount(TOTAL);
		const previous = page.getByRole("button", { name: "Mês anterior" });
		await previous.click();
		await expect(sectionOf(page, "Emitidas em fevereiro de 2027")).toBeVisible();
		await expect(rowsOf(list(page))).toHaveCount(TOTAL);
		// The month is under the list: changing it does not go back to the top.
		await expect(previous).toBeInViewport();
	});

	test("on paper the folded list is whole, without its button @phone-only", async ({
		page,
	}) => {
		await openInvoices(page, LONG);
		const all = page.getByRole("button", { name: `Ver todas (${TOTAL})` });
		await expect(rowsOf(list(page))).toHaveCount(3);
		await page.emulateMedia({ media: "print" });
		await expect(rowsOf(list(page))).toHaveCount(50);
		await expect(all).toBeHidden();
		await page.emulateMedia({ media: "screen" });
		await expect(rowsOf(list(page))).toHaveCount(3);
		await expect(all).toBeVisible();
	});

	test("a wide screen shows the list as before, without the fold", async ({ page }) => {
		for (const width of [768, 1280]) {
			await page.setViewportSize({ width, height: 900 });
			await openInvoices(page, LONG);
			await expect(rowsOf(list(page))).toHaveCount(50);
			await expect(page.getByRole("button", { name: /^Ver todas/ })).toHaveCount(0);
		}
		await showMore(page);
		await expect(rowsOf(list(page))).toHaveCount(TOTAL);
	});
});

test("other revenue still expected can have its nota, reached from its form", async ({
	page,
}, testInfo) => {
	const payer = uniqueName(testInfo, "Pagador Nota");
	await openScreen(page, `/${SLUG}/recebimentos`, "Recebimentos");
	await page.getByRole("button", { name: "Registrar recebimento" }).click();
	const dialog = receiptDialog(page);
	await dialog.getByRole("button", { name: "Outra receita", exact: true }).click();
	await interactive(dialog.getByLabel("Pagador"));
	await dialog.getByLabel("Pagador").selectOption({ label: "Novo pagador…" });
	await dialog.getByLabel("Nome do pagador").fill(payer);
	await dialog.getByLabel("Valor", { exact: true }).fill("900");
	await dialog.getByRole("switch", { name: "Já recebido" }).uncheck();
	await dialog.getByLabel("Previsto para").fill("2027-04-28");
	await dialog.getByRole("switch", { name: "Com nota fiscal" }).check();
	await expect(dialog).toContainText("Emitida hoje · R$ 900,00");
	await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
	await expect(dialog).toBeHidden();

	const waiting = rowsOf(sectionOf(page, "Outras receitas a receber")).filter({
		hasText: payer,
	});
	await waiting.getByRole("button", { name: /^Editar/ }).click();
	const edit = page.getByRole("dialog", { name: "Editar valor a receber" });
	const toInvoices = edit.getByRole("button", { name: /^Nota/ });
	await expect(toInvoices).toHaveText("Notas fiscais (1)…");
	// Deleting says why it cannot be done yet, and where.
	await edit.getByRole("button", { name: "Excluir…" }).click();
	const removal = page.getByRole("dialog", { name: "Excluir valor a receber?" });
	await expect(removal).toContainText(
		"Tem 1 nota fiscal registrada: exclua antes, em Editar → “Notas fiscais (1)…”.",
	);
	await removal.getByRole("button", { name: "Cancelar" }).click();

	// Half of it: the button says that something is missing.
	const reopen = () => waiting.getByRole("button", { name: /^Editar/ }).click();
	await reopen();
	await toInvoices.click();
	const notes = page.getByRole("dialog", { name: "Notas fiscais" });
	await expect(rowsOf(notes)).toContainText("Emitida em 15/03/2027");
	await notes.getByRole("button", { name: /^Editar nota/ }).click();
	const half = page.getByRole("dialog", { name: "Editar nota fiscal" });
	await half.getByLabel("Valor da nota").fill("450");
	await half.getByRole("button", { name: "Salvar", exact: true }).click();
	await expect(half).toBeHidden();
	await reopen();
	await expect(toInvoices).toHaveText("Notas fiscais (1), falta emitir…");

	await toInvoices.click();
	await notes.getByRole("button", { name: /^Excluir nota/ }).click();
	const question = page.getByRole("dialog", { name: "Excluir nota fiscal?" });
	await question.getByRole("button", { name: "Excluir", exact: true }).click();
	await expect(question).toBeHidden();
	await reopen();
	await expect(toInvoices).toHaveText("Nota a emitir…");

	await openInvoices(page, SLUG);
	await expect(pendingRow(page, payer)).toContainText("R$ 900,00");
	await expect(pendingRow(page, payer)).toContainText("Previsto para 28/04/2027");
});
