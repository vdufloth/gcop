import type { Page } from "@playwright/test";
import { share } from "../model/calculator.ts";
import { brl } from "../model/money.ts";
import {
	createAppointment,
	expectAppointmentPage,
	expectForecast,
	expectPreview,
	expectStatus,
	fillAppointment,
	listRows,
	openNewAppointment,
	openReady,
	pickNewPatient,
	saveAppointmentForm,
} from "../support/appointment-screens.ts";
import {
	FILTER_APPOINTMENTS,
	FILTER_MONTH,
	LONG_APPOINTMENTS,
	LONG_MONTH,
	type SeededAppointment,
	WIDE_MONTH,
	WIDE_PATIENT,
} from "../support/appointment-workshop-data.ts";
import { expect, test } from "../support/fixtures.ts";
import {
	expectMonth,
	expectTableFits,
	figureOf,
	showMore,
	uniqueName,
} from "../support/screen.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * The appointment form, the appointment's page and the month list. Tests that write work
 * in March 2027 ("today") with a patient of their own; the list filters and
 * totals are read from May 2026, which only the seed wrote.
 */

const SLUG = WORKSHOPS.appointments.slug;
/** The workshop clinic keeps the defaults: 6% tax, Parceira A 40%, Parceira B 25%. */
const TAX_BPS = 600;
const RATE_A_BPS = 4000;

const preview = (page: Page) => page.getByRole("region", { name: "Prévia" });

test.describe("new appointment", () => {
	test("the preview follows what is typed and the appointment is saved with it @phone @webkit", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Prévia");
		// R$ 333,33 with invoice, Parceira A and R$ 30,00 of material:
		// tax 6% = 19,9998 → 20,00; commission 40% = 133,332 → 133,33;
		// transfer 133,33 + 30,00 = 163,33; profit 333,33 − 20,00 − 163,33 = 150,00.
		const tax = share(33333, TAX_BPS);
		const commission = share(33333, RATE_A_BPS);
		const expected = {
			taxLabel: "Imposto (6%)",
			tax: brl(tax),
			commissionLabel: "Comissão (40%)",
			commission: brl(commission),
			transfer: brl(commission + 3000),
			profit: brl(33333 - tax - commission - 3000),
		};
		expect(expected.profit).toBe("R$ 150,00");

		await openNewAppointment(page, SLUG);
		await pickNewPatient(page, patient);
		await fillAppointment(page, {
			procedure: "Limpeza",
			amount: "333,33",
			material: "30",
			partner: "Parceira A",
			invoice: true,
		});
		await expectPreview(page, expected, "Parceira A");
		await saveAppointmentForm(page, patient);

		await expect(page.getByText("Atendimento criado.")).toBeVisible();
		await expectStatus(page, "Em aberto");
		await expect(figureOf(page, "Valor")).toHaveText("R$ 333,33");
		await expect(figureOf(page, "Recebido")).toHaveText("R$ 0,00");
		await expect(figureOf(page, "Em aberto")).toHaveText("R$ 333,33");
		await expect(figureOf(page, "Procedimento")).toHaveText("Limpeza");
		await expect(figureOf(page, "Parceiro")).toHaveText("Parceira A");
		await expect(figureOf(page, "Nota fiscal")).toHaveText("Sim (6%)");
		await expect(figureOf(page, "Material a repassar")).toHaveText("R$ 30,00");
		await expectForecast(page, expected);
		await expect(page.getByText("Nenhum recebimento registrado.")).toBeVisible();
	});

	test("without invoice and without partner there is no tax and no commission", async ({
		page,
	}) => {
		await openNewAppointment(page, SLUG);
		await fillAppointment(page, { amount: "250" });
		const plain = {
			taxLabel: "Imposto (sem nota)",
			tax: "R$ 0,00",
			commissionLabel: "Comissão (0%)",
			commission: "R$ 0,00",
			transfer: "R$ 0,00",
			profit: "R$ 250,00",
		};
		await expectPreview(page, plain, null);
		await expect(page.getByLabel("Comissão", { exact: true })).toBeDisabled();
		await expect(page.getByText("Sem parceiro não há comissão.")).toBeVisible();
	});

	test("a commission typed for the appointment wins over the partner's, and an invalid one shows no figures", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Comissão");
		await openNewAppointment(page, SLUG);
		await pickNewPatient(page, patient);
		await fillAppointment(page, { amount: "333,33", partner: "Parceira A" });
		const commission = page.getByLabel("Comissão", { exact: true });
		await expect(commission).toHaveValue("40");

		await commission.fill("150");
		await expect(
			page.getByText("Comissão inválida. Use um número de 0 a 100, como 40 ou 37,5."),
		).toBeVisible();
		await expect(figureOf(preview(page), "(−) Comissão")).toHaveText("—");
		await expect(figureOf(preview(page), "Lucro previsto")).toHaveText("—");

		// 37,5% of 333,33 = 124,99875 → 125,00; profit 333,33 − 125,00 = 208,33.
		await commission.fill("37,5");
		const typed = {
			taxLabel: "Imposto (sem nota)",
			tax: "R$ 0,00",
			commissionLabel: "Comissão (37,5%)",
			commission: brl(share(33333, 3750)),
			transfer: "R$ 125,00",
			profit: "R$ 208,33",
		};
		await expectPreview(page, typed, "Parceira A");
		await saveAppointmentForm(page, patient);
		await expectForecast(page, typed);

		// The frozen rate comes back in the edit form; emptied, it says what it means.
		await page.getByRole("link", { name: "Editar" }).click();
		await expect(commission).toHaveValue("37,5");
		await commission.fill("");
		await expect(commission).toHaveAttribute("placeholder", "Padrão do parceiro (40%)");
		await expect(figureOf(preview(page), "(−) Comissão (40%)")).toHaveText("R$ 133,33");
	});

	test("an amount or material that cannot be read shows no figures, an empty one is zero", async ({
		page,
	}) => {
		const profit = figureOf(preview(page), "Lucro previsto");
		const amountLine = figureOf(preview(page), "Valor");
		const materialLine = figureOf(preview(page), "(−) Material");
		await openNewAppointment(page, SLUG);
		await fillAppointment(page, { amount: "abc" });
		await expect(amountLine).toHaveText("—");
		await expect(profit).toHaveText("—");
		await fillAppointment(page, { amount: "" });
		await expect(amountLine).toHaveText("R$ 0,00");
		await fillAppointment(page, { amount: "100", material: "x" });
		await expect(amountLine).toHaveText("R$ 100,00");
		await expect(materialLine).toHaveText("—");
		await expect(profit).toHaveText("—");
		// The four figures of narrow screens, the same.
		await page.setViewportSize({ width: 390, height: 844 });
		await expect(preview(page).getByRole("definition")).toHaveText([
			"—",
			"—",
			"—",
			"—",
		]);
		await fillAppointment(page, { material: "" });
		await expect(profit).toHaveText("R$ 100,00");
	});

	test("material without a partner is warned about", async ({ page }) => {
		await openNewAppointment(page, SLUG);
		await fillAppointment(page, { amount: "100", material: "10" });
		const warning = page
			.getByRole("status")
			.filter({ hasText: "Material sem parceiro" });
		await expect(warning).toContainText(
			"aparece como “Sem parceiro” no repasse do mês",
		);
		// Material leaves the profit even with nobody to receive it.
		await expect(figureOf(preview(page), "Lucro previsto")).toHaveText("R$ 90,00");
		await fillAppointment(page, { partner: "Parceira B" });
		await expect(warning).toBeHidden();
	});

	test('"Recebido agora" registers the receipt together with the appointment', async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Recebido");
		await openNewAppointment(page, SLUG);
		await pickNewPatient(page, patient);
		await fillAppointment(page, {
			amount: "250",
			partner: "Parceira A",
			invoice: true,
		});
		await page.getByRole("switch", { name: "Recebido agora" }).check();
		const received = page.getByLabel("Valor recebido");
		await expect(received).toHaveValue("250,00");
		// Untouched, it follows the appointment's amount.
		await fillAppointment(page, { amount: "300" });
		await expect(received).toHaveValue("300,00");
		await page.getByLabel("Forma de pagamento").selectOption({ label: "Pix" });
		await saveAppointmentForm(page, patient);

		await expectStatus(page, "Pago");
		await expect(figureOf(page, "Recebido")).toHaveText("R$ 300,00");
		await expect(figureOf(page, "Em aberto")).toHaveText("R$ 0,00");
		// One receipt, dated as the appointment: 40% of commission.
		await expect(page.getByRole("button", { name: /^Editar recebimento/ })).toHaveCount(
			1,
		);
		await expect(page.getByText("15/03/2027 · Pix")).toBeVisible();
		// (The forecast says "Comissão (40%)".)
		await expect(page.getByText("Comissão R$ 120,00", { exact: true })).toBeVisible();
	});

	test("a date more than a year away is saved only after a second confirmation", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Data");
		await openNewAppointment(page, SLUG);
		await pickNewPatient(page, patient);
		await fillAppointment(page, { date: "2028-06-01", amount: "80" });
		const warning = page.getByText("A data 01/06/2028 está a mais de um ano de hoje.");
		await expect(warning).toBeVisible();

		await page.getByRole("button", { name: "Salvar", exact: true }).click();
		const anyway = page.getByRole("button", { name: "Salvar mesmo assim" });
		await expect(anyway).toBeVisible();
		await expect(page.getByRole("heading", { name: "Novo atendimento" })).toBeVisible();

		// A normal date takes the warning and the confirmation away.
		await fillAppointment(page, { date: "2027-03-10" });
		await expect(warning).toBeHidden();
		await expect(anyway).toBeHidden();

		// The same date again was already confirmed: the button goes straight to it.
		await fillAppointment(page, { date: "2028-06-01" });
		await anyway.click();
		await expectAppointmentPage(page, patient);
		await expect(page.getByText("Atendimento · 01/06/2028")).toBeVisible();
	});

	test("a date outside the accepted range is refused", async ({ page }, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Fora");
		await openNewAppointment(page, SLUG);
		await pickNewPatient(page, patient);
		// Today is 15/03/2027: the latest date is five years ahead.
		await fillAppointment(page, { date: "2040-01-01", amount: "80" });
		// Refused at once: there is nothing to confirm about a date that cannot be saved.
		await expect(page.getByRole("button", { name: "Salvar mesmo assim" })).toBeHidden();
		await page.getByRole("button", { name: "Salvar", exact: true }).click();
		await expect(
			page.getByText("A data deve ficar entre 01/01/2000 e 15/03/2032."),
		).toBeVisible();
		await expect(page.getByRole("heading", { name: "Novo atendimento" })).toBeVisible();
	});

	test("saving without a patient or with an invalid amount says what is missing", async ({
		page,
	}, testInfo) => {
		await openNewAppointment(page, SLUG);
		await fillAppointment(page, { amount: "abc" });
		await page.getByRole("button", { name: "Salvar", exact: true }).click();
		await expect(
			page.getByText("Valor inválido. Use um número como 250,00."),
		).toBeVisible();
		await fillAppointment(page, { amount: "50" });
		await page.getByRole("button", { name: "Salvar", exact: true }).click();
		await expect(page.getByText("Escolha o paciente.")).toBeVisible();
		await pickNewPatient(page, uniqueName(testInfo, "Paciente Faltava"));
		await page.getByRole("button", { name: "Salvar", exact: true }).click();
		await expect(page.getByText("Atendimento criado.")).toBeVisible();
	});
});

/** Totals of a set of seeded appointments, as the month list shows them. */
function listTotals(appointments: SeededAppointment[]) {
	const received = (appointment: SeededAppointment) =>
		appointment.receipts.reduce((total, receipt) => total + receipt.amount, 0);
	return {
		billed: appointments.reduce((total, appointment) => total + appointment.amount, 0),
		received: appointments.reduce(
			(total, appointment) => total + received(appointment),
			0,
		),
		// Only positive balances: an overpaid appointment does not reduce what the others owe.
		open: appointments.reduce(
			(total, appointment) =>
				total + Math.max(0, appointment.amount - received(appointment)),
			0,
		),
		overpaid: appointments.reduce(
			(total, appointment) =>
				total + Math.max(0, received(appointment) - appointment.amount),
			0,
		),
	};
}

async function expectListed(
	page: Page,
	appointments: SeededAppointment[],
	counted: string,
) {
	const totals = listTotals(appointments);
	await expect(page.getByText(counted)).toBeVisible();
	await expect(listRows(page)).toHaveCount(appointments.length);
	await expect(figureOf(page, "Valor")).toHaveText(brl(totals.billed));
	await expect(figureOf(page, "Recebido destes atendimentos")).toHaveText(
		brl(totals.received),
	);
	await expect(figureOf(page, "Em aberto")).toHaveText(brl(totals.open));
}

test.describe("the form by width", () => {
	const boxOf = async (page: Page, name: string) => {
		const main = page.getByRole("main");
		const control = main.getByRole("button", { name, exact: true });
		// "Cancelar" is a link.
		const link = main.getByRole("link", { name, exact: true });
		const box = await control.or(link).boundingBox();
		if (!box) throw new Error(`The button "${name}" must be laid out.`);
		return box;
	};

	test("from 1024 px on, the preview and the buttons stay beside the fields", async ({
		page,
	}) => {
		for (const viewport of [
			{ width: 1024, height: 768 },
			{ width: 1280, height: 600 },
		]) {
			await page.setViewportSize(viewport);
			await openNewAppointment(page, SLUG);
			await fillAppointment(page, { amount: "100", material: "10" });
			await expect(preview(page).getByRole("term")).toHaveText([
				"Valor",
				/^\(−\) Imposto/,
				/^\(−\) Comissão/,
				"(−) Material",
				"Lucro previsto",
				"Repasse sem parceiro:",
			]);
			// Down at the last field, the profit and "Salvar" are still in sight.
			const notes = page.getByLabel("Observações");
			await notes.scrollIntoViewIfNeeded();
			await notes.focus();
			await expect(figureOf(preview(page), "Lucro previsto")).toBeInViewport({
				ratio: 1,
			});
			const save = page.getByRole("button", { name: "Salvar", exact: true });
			await expect(save).toBeInViewport({ ratio: 1 });
			const field = await page.getByLabel("Valor", { exact: true }).boundingBox();
			const button = await boxOf(page, "Cancelar");
			expect(button.x).toBeGreaterThan((field?.x ?? 0) + (field?.width ?? 0));
		}
	});

	test("under 1024 px it is one column, with the buttons at the end", async ({
		page,
	}) => {
		for (const width of [390, 768, 1023]) {
			await page.setViewportSize({ width, height: 900 });
			await openNewAppointment(page, SLUG);
			await expect(preview(page).getByRole("term")).toHaveCount(4);
			const notes = await page.getByLabel("Observações").boundingBox();
			const save = await boxOf(page, "Salvar");
			expect(save.y).toBeGreaterThan((notes?.y ?? 0) + (notes?.height ?? 0));
		}
	});
});

test.describe("month list", () => {
	const [paid, partial, open, overpaid] = FILTER_APPOINTMENTS;

	test.beforeEach(async ({ page }) => {
		await openReady(
			page,
			`/${SLUG}/atendimentos?month=${FILTER_MONTH}`,
			"Atendimentos",
		);
	});

	test("lists the month with each appointment's status and the totals @phone", async ({
		page,
		isPhone,
	}) => {
		// Faturado 1.600,00; recebido 510,00; em aberto 120,00 + 1.000,00; pago a mais 30,00.
		expect(listTotals(FILTER_APPOINTMENTS)).toEqual({
			billed: 160000,
			received: 51000,
			open: 112000,
			overpaid: 3000,
		});
		await expectListed(page, FILTER_APPOINTMENTS, "4 atendimentos no mês");
		await expect(page.getByText("pago a mais R$ 30,00", { exact: true })).toBeVisible();

		const rows = listRows(page);
		const row = (date: string) => rows.filter({ hasText: date });
		await expect(row("04/05/2026")).toContainText("Pago");
		await expect(row("04/05/2026")).toContainText("Parceira A");
		await expect(row("11/05/2026")).toContainText("Parcial");
		await expect(row("18/05/2026")).toContainText("Em aberto");
		if (isPhone) {
			await expect(row("11/05/2026")).toContainText(
				"Recebido R$ 80,00 · falta R$ 120,00",
			);
			await expect(row("18/05/2026")).toContainText("Nada recebido");
			await expect(row("18/05/2026")).toContainText("NF a emitir");
			await expect(row("25/05/2026")).toContainText(
				"Recebido R$ 130,00 · pago a mais R$ 30,00",
			);
			await expect(page.getByRole("table")).toHaveCount(0);
			return;
		}
		// From `lg` on, a table with one figure per column.
		await expect(
			page.getByRole("table", { name: "Atendimentos" }).getByRole("columnheader"),
		).toHaveText([
			"Data",
			"Paciente",
			"Procedimento",
			"Parceiro",
			"Valor",
			"Recebido",
			"Falta",
			"NF",
			"Situação",
		]);
		await expect(row("11/05/2026").getByRole("cell")).toHaveText([
			"11/05/2026",
			// The second line under the name is for the narrower table.
			/^Paciente Filtro Dois/,
			"Restauração",
			"Parceira B",
			"R$ 200,00",
			"R$ 80,00",
			"R$ 120,00",
			"Não",
			"Parcial",
		]);
		await expect(row("18/05/2026").getByRole("cell").nth(7)).toHaveText("A emitir");
		await expect(row("25/05/2026").getByRole("cell").nth(6)).toHaveText(
			/^pago a mais\s*R\$\s*30,00$/,
		);
	});

	test("a click anywhere on a row of the table opens the appointment", async ({
		page,
	}) => {
		await listRows(page)
			.filter({ hasText: "11/05/2026" })
			.getByRole("cell", { name: "Parceira B", exact: true })
			.click();
		await expectStatus(page, "Parcial");
	});

	test("filters by status and partner, and keeps them in the address", async ({
		page,
	}) => {
		await page.getByLabel("Situação").selectOption({ label: "Pago" });
		await expectListed(page, [paid, overpaid], "2 atendimentos no filtro");
		await expect(page).toHaveURL(/status=paid/);

		await page.getByLabel("Situação").selectOption({ label: "Todas as situações" });
		await page.getByLabel("Parceiro").selectOption({ label: "Parceira B" });
		await expectListed(page, [partial], "1 atendimento no filtro");
		await expect(page).toHaveURL(/partner=/);

		await page.getByLabel("Situação").selectOption({ label: "Pago" });
		await expect(page.getByText("Nenhum atendimento com esses filtros.")).toBeVisible();
	});

	test("the name filter narrows the list without going to the address", async ({
		page,
	}) => {
		await page.getByLabel("Filtrar por paciente").fill("filtro dois");
		await expectListed(page, [partial], "1 atendimento no filtro");
		expect(page.url()).not.toMatch(/filtro|dois/i);

		// Accents and case do not matter.
		await page.getByLabel("Filtrar por paciente").fill("JOAO");
		await expectListed(page, [open], "1 atendimento no filtro");
		expect(page.url()).not.toMatch(/joao/i);
	});

	test("an unknown partner or month in the address falls back to the default", async ({
		page,
	}) => {
		await openReady(
			page,
			`/${SLUG}/atendimentos?month=1999-01&partner=nao-existe`,
			"Atendimentos",
		);
		await expect(
			page.getByText(
				"O parceiro do endereço não existe nesta clínica; mostrando todos.",
			),
		).toBeVisible();
		await expect(page.getByLabel("Parceiro")).toHaveValue("");
		await expectMonth(page, "Ir para o mês", "2027-03");
	});

	test("the month switcher adds up quick clicks", async ({ page }) => {
		const next = page.getByRole("button", { name: "Próximo mês" });
		await next.click();
		await next.click();
		await expectMonth(page, "Ir para o mês", "2026-07");
		await expect(page.getByText("Nenhum atendimento no mês.")).toBeVisible();
		await expect(page).toHaveURL(/month=2026-07/);
	});
});

test("a new appointment is listed in its month and found by name", async ({
	page,
}, testInfo) => {
	const patient = uniqueName(testInfo, "Paciente Listado");
	await createAppointment(page, SLUG, patient, { amount: "120", procedure: "Limpeza" });
	await page.getByRole("link", { name: "Atendimentos" }).first().click();
	await expect(
		page.getByRole("heading", { name: "Atendimentos", level: 1 }),
	).toBeVisible();
	await page.getByLabel("Filtrar por paciente").fill(patient);
	await expect(page.getByText("1 atendimento no filtro")).toBeVisible();
	const row = listRows(page);
	await expect(row).toContainText("15/03/2027");
	await expect(row).toContainText("Limpeza");
	await expect(row).toContainText("R$ 120,00");
	await expect(row).toContainText("Em aberto");
});

test.describe("a long month", () => {
	const total = LONG_APPOINTMENTS.length;

	test.beforeEach(async ({ page }) => {
		await openReady(page, `/${SLUG}/atendimentos?month=${LONG_MONTH}`, "Atendimentos");
	});

	test("shows the first 50 and the rest on “Mostrar mais”, with the month's totals @phone", async ({
		page,
	}) => {
		expect(total).toBeGreaterThan(50);
		const billed = LONG_APPOINTMENTS.reduce(
			(sum, appointment) => sum + appointment.amount,
			0,
		);
		await expect(page.getByText(`${total} atendimentos no mês`)).toBeVisible();
		await expect(figureOf(page, "Valor")).toHaveText(brl(billed));
		await expect(listRows(page)).toHaveCount(50);
		await expect(
			page.getByText(`Mostrando 50 de ${total} atendimentos.`),
		).toBeVisible();
		await showMore(page);
		await expect(listRows(page)).toHaveCount(total);
		await expect(page.getByRole("button", { name: "Mostrar mais" })).toHaveCount(0);
	});

	test("scrolling to the end of the list brings the next rows by itself", async ({
		page,
	}) => {
		await expect(listRows(page)).toHaveCount(50);
		await page
			.getByText(`Mostrando 50 de ${total} atendimentos.`)
			.scrollIntoViewIfNeeded();
		await expect(listRows(page)).toHaveCount(total);
	});

	test("the header row stays in sight while the table scrolls", async ({ page }) => {
		await listRows(page).nth(40).scrollIntoViewIfNeeded();
		await expect(page.getByRole("columnheader", { name: "Paciente" })).toBeInViewport();
	});

	test("a filter starts the list again from its first rows", async ({ page }) => {
		await showMore(page);
		await expect(listRows(page)).toHaveCount(total);
		await page.getByLabel("Filtrar por paciente").fill("lista longa");
		await expect(page.getByText(`${total} atendimentos no filtro`)).toBeVisible();
		await expect(listRows(page)).toHaveCount(50);
	});
});

test("the table holds its widest rows whole at 1024 and 1280 px", async ({ page }) => {
	for (const width of [1024, 1280]) {
		await page.setViewportSize({ width, height: 900 });
		await openReady(page, `/${SLUG}/atendimentos?month=${WIDE_MONTH}`, "Atendimentos");
		await expect(listRows(page).filter({ hasText: WIDE_PATIENT })).toHaveCount(2);
		await expectTableFits(page.getByRole("table", { name: "Atendimentos" }));
		const overpaid = listRows(page).filter({ hasText: "05/10/2026" });
		const status = overpaid.getByText("Pago", { exact: true });
		await expect(status).toBeInViewport({ ratio: 1 });
	}
});
