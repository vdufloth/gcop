import type { Locator, Page } from "@playwright/test";
import { brl } from "../model/money.ts";
import { expect, test } from "../support/fixtures.ts";
import { clinicPath, figureOf } from "../support/screen.ts";
import { PAY_MONTH, PAY_TOTAL, payeeOf } from "../support/transfer-data.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * Paying a partner's transfer, from both screens of the report. Each run of a
 * test has a partner of its own in "oficina-repasses" (support/transfer-data.ts)
 * and leaves its transfer as it found it.
 */

const SLUG = WORKSHOPS.transfers.slug;
const OVERVIEW = clinicPath(SLUG, `/relatorios/parceiro?month=${PAY_MONTH}`);

const dialogOf = (page: Page) => page.getByRole("dialog");

async function openRow(page: Page, partner: string): Promise<Locator> {
	await page.goto(OVERVIEW);
	const row = page.getByRole("main").getByRole("listitem").filter({ hasText: partner });
	await expect(row).toBeVisible();
	return row;
}

async function submit(page: Page, name: string): Promise<void> {
	await dialogOf(page).getByRole("button", { name, exact: true }).click();
	await expect(dialogOf(page)).toBeHidden();
}

test("a transfer is paid short, corrected in the same payment and undone @phone", async ({
	page,
}, testInfo) => {
	const partner = payeeOf(testInfo, 0);
	const row = await openRow(page, partner);
	await expect(row).toContainText("Vencido há 5 dias");
	await expect(row).toContainText("Venceu em 10/03/2027");

	await row.getByRole("button", { name: /^Registrar pagamento/ }).click();
	const dialog = dialogOf(page);
	await expect(dialog).toContainText(`${partner}, repasse de fevereiro de 2027.`);
	await expect(dialog.getByLabel("Pago em")).toHaveValue("2027-03-15");
	await expect(dialog.getByLabel("Valor pago")).toHaveValue("452,69");
	await dialog.getByLabel("Pago em").fill("2027-02-26");
	await expect(dialog).toContainText("o repasse conta em fevereiro de 2027");
	await dialog.getByLabel("Pago em").fill("2027-03-10");
	await dialog.getByLabel("Valor pago").fill("412,69");
	await submit(page, "Registrar pagamento");
	await expect(page.getByText("Pagamento registrado.")).toBeVisible();
	await expect(row).toContainText("Pago a menos");
	await expect(row).toContainText("Pago em 10/03/2027");
	await expect(row).toContainText("Faltam R$\u00a040,00 para o total do mês");

	await row.getByRole("button", { name: /^Alterar pagamento/ }).click();
	await expect(dialog.getByRole("note")).toContainText("a mais que o valor pago");
	await dialog.getByRole("button", { name: /^Usar o total de agora/ }).click();
	await expect(dialog.getByLabel("Valor pago")).toHaveValue("452,69");
	// The same payment, the same date.
	await expect(dialog.getByLabel("Pago em")).toHaveValue("2027-03-10");
	await submit(page, "Salvar");
	await expect(row.getByText("Pago", { exact: true })).toBeVisible();
	await expect(row).not.toContainText("Faltam");

	await row.getByRole("button", { name: /^Alterar pagamento/ }).click();
	await dialog.getByRole("button", { name: "Desfazer pagamento…" }).click();
	const confirm = page.getByRole("alertdialog").or(dialogOf(page));
	await expect(confirm).toContainText(`Desfazer o pagamento de ${partner}?`);
	await confirm
		.getByRole("button", { name: "Desfazer pagamento", exact: true })
		.click();
	await expect(row).toContainText("Vencido há 5 dias");
	await expect(row.getByRole("button", { name: /^Registrar pagamento/ })).toBeVisible();
});

test("the statement registers it too, refuses a future date, and shows paid too much @phone", async ({
	page,
}, testInfo) => {
	const partner = payeeOf(testInfo, 1);
	const row = await openRow(page, partner);
	await row.getByRole("link", { name: /^Ver relatório/ }).click();
	const box = page.getByRole("region", { name: "Pagamento do repasse" });
	await box.getByRole("button", { name: /^Registrar pagamento/ }).click();
	const dialog = dialogOf(page);
	await dialog.getByLabel("Pago em").fill("2027-03-16");
	await dialog
		.getByRole("button", { name: "Registrar pagamento", exact: true })
		.click();
	await expect(dialog).toBeVisible();
	await expect(dialog.getByLabel("Pago em")).toHaveAttribute("aria-invalid", "true");
	await dialog.getByLabel("Pago em").fill("2027-03-12");
	await dialog.getByLabel("Valor pago").fill("500");
	await submit(page, "Registrar pagamento");
	await expect(box).toContainText("Pago a mais");
	await expect(box).toContainText("R$\u00a047,31 a mais");
	await expect(figureOf(page, "Total a receber").first()).toHaveText(brl(PAY_TOTAL));

	await box.getByRole("button", { name: /^Alterar pagamento/ }).click();
	await expect(dialog.getByRole("note")).toContainText("a menos que o valor pago");
	await dialog.getByRole("button", { name: "Desfazer pagamento…" }).click();
	await page.getByRole("button", { name: "Desfazer pagamento", exact: true }).click();
	await expect(box).toContainText("Vencido há 5 dias");
});
