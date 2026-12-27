import type { Page } from "@playwright/test";
import { share } from "../model/calculator.ts";
import { brl } from "../model/money.ts";
import {
	expectForecast,
	fillAppointment,
	openEntryOf,
	receiptFigures,
	saveNewEntry,
} from "../support/entry-terms-screen.ts";
import { expect, test } from "../support/fixtures.ts";
import {
	FROZEN_ENTRY,
	FROZEN_PATIENT,
	PARTNER_A_BPS,
	TAX_AFTER_BPS,
	TAX_AT_SEED_BPS,
	UNINVOICED_ENTRY,
	UNINVOICED_PATIENT,
} from "../support/frozen-rates-data.ts";
import { clinicPath, openScreen, tableRows, uniqueName } from "../support/screen.ts";
import {
	addPartner,
	openSettings,
	setClinicTaxRate,
	submitDialog,
} from "../support/settings-screen.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * Frozen rates, in the workshop "oficina-percentuais": changing the clinic's
 * tax rate or a partner's commission must not move entries and receipts that
 * already exist. The seed created two entries while the tax rate was 6%; the
 * tests raise it to 10% (always the same value, so repeating is harmless) and
 * use a partner of their own for the commission.
 */

const SLUG = WORKSHOPS.frozenRates.slug;
const SEED_MONTH = "2027-03";

function receiptRow(page: Page, amount: number) {
	return page.getByRole("listitem").filter({ hasText: brl(amount) });
}

test("an entry and its receipt keep the tax rate they were created with", async ({
	page,
}) => {
	await setClinicTaxRate(page, SLUG, "10");
	await openEntryOf(page, SLUG, SEED_MONTH, FROZEN_PATIENT);

	// R$ 1.000,09 at 6% = 60,0054 → 60,01; at 40% = 400,036 → 400,04.
	const tax = share(FROZEN_ENTRY.amount, TAX_AT_SEED_BPS);
	const commission = share(FROZEN_ENTRY.amount, PARTNER_A_BPS);
	expect([tax, commission]).toEqual([6001, 40004]);
	const transfer = commission + FROZEN_ENTRY.material;
	await expectForecast(page, {
		taxBps: TAX_AT_SEED_BPS,
		tax,
		commissionBps: PARTNER_A_BPS,
		commission,
		transfer,
		profit: FROZEN_ENTRY.amount - tax - transfer,
	});

	// The receipt of R$ 400,09: 24,0054 → 24,01 of tax, 160,036 → 160,04 of commission.
	const receiptTax = share(FROZEN_ENTRY.received, TAX_AT_SEED_BPS);
	const receiptCommission = share(FROZEN_ENTRY.received, PARTNER_A_BPS);
	expect([receiptTax, receiptCommission]).toEqual([2401, 16004]);
	const figures = receiptFigures(
		receiptTax,
		receiptCommission,
		FROZEN_ENTRY.received - receiptTax - receiptCommission,
	);
	await expect(receiptRow(page, FROZEN_ENTRY.received)).toContainText(figures);

	// The monthly list of receipts reads the same frozen terms.
	await openScreen(
		page,
		clinicPath(SLUG, `/recebimentos?month=${SEED_MONTH}`),
		"Recebimentos",
	);
	// From `lg` on the month list is a table: tax, commission and profit in columns.
	const cells = tableRows(page).filter({ hasText: FROZEN_PATIENT }).getByRole("cell");
	await expect(cells.nth(5)).toHaveText(brl(receiptTax));
	await expect(cells.nth(6)).toHaveText(brl(receiptCommission));
	await expect(cells.nth(7)).toHaveText(
		brl(FROZEN_ENTRY.received - receiptTax - receiptCommission),
	);
});

test("a new entry uses the clinic's current tax rate", async ({ page }) => {
	await setClinicTaxRate(page, SLUG, "10");
	await fillAppointment(page, SLUG, {
		patient: "Paciente Dois",
		amount: "1.000,09",
		partner: null,
		invoice: true,
	});
	// R$ 1.000,09 at 10% = 100,009 → 100,01; no partner, so no commission.
	const expected = {
		taxBps: TAX_AFTER_BPS,
		tax: 10001,
		commissionBps: 0,
		commission: 0,
		transfer: 0,
		profit: 100009 - 10001,
	};
	await expectForecast(page.getByRole("region", { name: "Prévia" }), expected);
	await saveNewEntry(page);
	await expectForecast(page, expected);
});

test("turning the invoice on in an edit applies the rate frozen at creation", async ({
	page,
}) => {
	await setClinicTaxRate(page, SLUG, "10");
	await openEntryOf(page, SLUG, SEED_MONTH, UNINVOICED_PATIENT);
	await page.getByRole("link", { name: "Editar" }).click();
	await expect(page.getByRole("heading", { name: "Editar atendimento" })).toBeVisible();

	const preview = page.getByRole("region", { name: "Prévia" });
	await expect(preview.getByRole("term").first()).toHaveText("Imposto (sem nota)");
	// Not saved: the preview is enough, and the seeded entry stays as it is.
	await page.getByRole("switch", { name: "Com nota fiscal" }).click();
	// R$ 200,50 at the 6% of its creation = 12,03 (at today's 10% it would be 20,05).
	const tax = share(UNINVOICED_ENTRY.amount, TAX_AT_SEED_BPS);
	expect(tax).toBe(1203);
	await expectForecast(preview, {
		taxBps: TAX_AT_SEED_BPS,
		tax,
		commissionBps: 0,
		commission: 0,
		transfer: 0,
		profit: UNINVOICED_ENTRY.amount - tax,
	});
});

test("an entry and its receipts keep the commission of when it was created", async ({
	page,
}, testInfo) => {
	const partner = uniqueName(testInfo, "Parceira Percentual");
	await openSettings(page, SLUG, "Parceiros");
	await addPartner(page, partner, "40");

	await fillAppointment(page, SLUG, {
		patient: "Paciente Teste",
		amount: "333,33",
		partner,
		invoice: false,
		receivedNow: "111,11",
	});
	await saveNewEntry(page);
	const entryUrl = page.url();
	// R$ 333,33 at 40% = 133,332 → 133,33; without invoice there is no tax.
	const created = {
		taxBps: null,
		tax: 0,
		commissionBps: 4000,
		commission: 13333,
		transfer: 13333,
		profit: 33333 - 13333,
	};
	await expectForecast(page, created);
	// R$ 111,11 at 40% = 44,444 → 44,44.
	const firstReceipt = receiptFigures(0, 4444, 11111 - 4444);
	await expect(receiptRow(page, 11111)).toContainText(firstReceipt);

	await openSettings(page, SLUG, "Parceiros");
	await page.getByRole("button", { name: `Editar ${partner}`, exact: true }).click();
	await submitDialog(page, { Comissão: "12,5" });
	await expect(page.getByText("Parceiro salvo.").first()).toBeVisible();

	await page.goto(entryUrl);
	await expectForecast(page, created);
	await expect(receiptRow(page, 11111)).toContainText(firstReceipt);

	// A receipt registered now still freezes the entry's 40%: R$ 100,00 → 40,00.
	await page.getByRole("button", { name: "Registrar recebimento" }).click();
	const dialog = page.getByRole("dialog");
	await dialog.getByLabel("Valor", { exact: true }).fill("100,00");
	await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
	await expect(receiptRow(page, 10000)).toContainText(receiptFigures(0, 4000, 6000));

	// A new entry with the same partner takes today's 12,5%: R$ 200,00 → 25,00.
	await fillAppointment(page, SLUG, {
		patient: "Paciente Teste",
		amount: "200,00",
		partner,
		invoice: false,
	});
	const today = {
		taxBps: null,
		tax: 0,
		commissionBps: 1250,
		commission: 2500,
		transfer: 2500,
		profit: 20000 - 2500,
	};
	await expectForecast(page.getByRole("region", { name: "Prévia" }), today);
	await saveNewEntry(page);
	await expectForecast(page, today);
});
