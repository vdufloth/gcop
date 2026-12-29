import type { Locator, Page } from "@playwright/test";
import { monthSummary, partnerReport, transferPaid } from "../model/calculator.ts";
import {
	CLINIC,
	CURRENT_MONTH,
	PARTNERS,
	PATIENTS,
	PAYER,
	type PartnerKey,
} from "../model/dataset.ts";
import { brl, monthName } from "../model/money.ts";
import { expect, test } from "../support/fixtures.ts";
import {
	type ExpectedCommissionLine,
	type ExpectedMaterialLine,
	type ExpectedOverviewRow,
	type ExpectedStatement,
	expectedOverviewRows,
	expectedPayment,
	expectedStatement,
	inOrder,
	mainItems,
	openOverview,
	openStatement,
	partnerName,
	REPORT_PATH,
	STATEMENTS,
	statementHeading,
} from "../support/partner-report-screen.ts";
import { accountMenu, figureOf } from "../support/screen.ts";

/*
 * Relatório do parceiro, read-only on "exemplo": every figure comes from the
 * independent calculator (model/calculator.ts).
 */

const MONTHS = ["2027-01", "2027-02", "2027-03"];
const UNASSIGNED_NOTE =
	"Material de atendimentos sem parceiro: sai do lucro, mas não entra no relatório de nenhum parceiro.";

function overviewRowText(row: ExpectedOverviewRow, month: string): RegExp {
	const amounts = `Comissões ${brl(row.commission)} · Material ${brl(row.material)}`;
	if (row.key === "none") {
		return inOrder(row.name, amounts, UNASSIGNED_NOTE, brl(row.total));
	}
	const name = row.active ? [row.name] : [row.name, "Inativo"];
	const { badge, when, difference } = expectedPayment(row.key, month);
	const standing = [when, difference].filter(Boolean).join(". ");
	const action = when.startsWith("Pago") ? "Alterar pagamento" : "Registrar pagamento";
	return inOrder(
		...name,
		badge ?? "",
		amounts,
		standing,
		`Ver relatório de ${row.name}`,
		brl(row.total),
		badge === null ? "" : `${action} de ${row.name}`,
	);
}

async function expectOverview(page: Page, month: string): Promise<void> {
	const summary = monthSummary(month);
	await expect(figureOf(page, "Comissões")).toHaveText(brl(summary.commission));
	await expect(figureOf(page, "Material")).toHaveText(brl(summary.material));
	await expect(figureOf(page, "Total a repassar")).toHaveText(
		brl(summary.transferTotal),
	);
	const missing = PARTNERS.map(({ key }) => transferPaid(key, month).missing);
	const left = missing.reduce((total, cents) => total + cents, 0);
	await expect(figureOf(page, "Falta pagar")).toHaveText(brl(left));
	await expect(mainItems(page)).toHaveText(
		expectedOverviewRows(month).map((row) => overviewRowText(row, month)),
	);
}

for (const month of MONTHS) {
	test(`overview of ${month}: cards and one row per partner @phone`, async ({
		page,
	}) => {
		await openOverview(page, month);
		await expectOverview(page, month);
	});
}

test("overview: only partners have a link, and the row opens the statement of the same month", async ({
	page,
}) => {
	await openOverview(page, "2027-03");
	const unassigned = mainItems(page).filter({ hasText: "Sem parceiro" });
	await expect(unassigned.getByRole("link")).toHaveCount(0);
	await mainItems(page).filter({ hasText: "Parceira C" }).getByRole("link").click();
	await expect(statementHeading(page, "C")).toBeVisible();
	await expect(page.getByText("Mês: março de 2027")).toBeVisible();
	await expect(figureOf(page, "Total a receber").first()).toHaveText(
		brl(partnerReport("C", "2027-03").total),
	);
});

test("overview: the month switcher and an out-of-range month", async ({ page }) => {
	await openOverview(page, "2027-03");
	await page.getByRole("button", { name: "Mês anterior" }).click();
	await expect(page.getByText(monthName("2027-02"), { exact: true })).toBeVisible();
	await expectOverview(page, "2027-02");
	// Outside 2000–2099 the address falls back to the clinic's current month.
	await page.goto(`${REPORT_PATH}?month=1999-12`);
	await expect(page.getByText(monthName(CURRENT_MONTH), { exact: true })).toBeVisible();
	await expectOverview(page, CURRENT_MONTH);
});

function commissionCells(line: ExpectedCommissionLine): string[] {
	const { receivedOn, billedTo, what, launchedOn, received, rate, commission } = line;
	return [receivedOn, billedTo, what ?? "—", launchedOn, received, rate, commission];
}

function commissionStack(line: ExpectedCommissionLine): RegExp {
	const first = [`Recebido em ${line.receivedOn}`, line.what]
		.filter(Boolean)
		.join(" · ");
	const second = `${line.origin} · ${line.received} × ${line.rate}`;
	return inOrder(line.billedTo, first, second, line.commission);
}

function materialStack(line: ExpectedMaterialLine): RegExp {
	const detail = [line.origin, line.what].filter(Boolean).join(" · ");
	return inOrder(line.billedTo, detail, line.material);
}

/** Body rows of a section's table, without the header row. */
function bodyRows(section: Locator): Locator {
	return section.getByRole("row").filter({ has: section.page().getByRole("cell") });
}

async function expectRows(rows: Locator, expected: string[][]): Promise<void> {
	await expect(rows).toHaveCount(expected.length);
	for (const [index, cells] of expected.entries()) {
		const row = rows.nth(index);
		// The total row starts with its header ("Total das comissões").
		await expect(row.getByRole("rowheader").or(row.getByRole("cell"))).toHaveText(
			cells,
		);
	}
}

/**
 * Wide screens: one table per section, with its total row. On paper the last
 * table ends with the total to receive, which the screen has in a box.
 */
async function expectTables(
	page: Page,
	expected: ExpectedStatement,
	onPaper = false,
): Promise<void> {
	const grandTotal = onPaper ? [["Total a receber", expected.total]] : [];
	const noMaterial = onPaper ? [["Material a repassar: nenhum no mês", "R$ 0,00"]] : [];
	const commissions = page.getByRole("region", { name: "Comissões" });
	if (expected.commissions.length === 0) {
		await expect(
			commissions.getByText("Nenhum recebimento deste parceiro no mês."),
		).toBeVisible();
	} else {
		const count = expected.commissions.length;
		const total = [
			`Total das comissões (${count})`,
			expected.receivedTotal,
			"",
			expected.commissionTotal,
		];
		await expectRows(bodyRows(commissions), [
			...expected.commissions.map(commissionCells),
			total,
			...(expected.materials.length === 0 ? [...noMaterial, ...grandTotal] : []),
		]);
	}
	const materials = page.getByRole("region", { name: "Material a repassar" });
	if (expected.materials.length === 0) {
		// Paper says so in the commissions' table, over the total.
		if (onPaper) return expect(materials).toBeHidden();
		await expect(
			materials.getByText("Nenhum material deste parceiro no mês."),
		).toBeVisible();
		return;
	}
	const lines = expected.materials.map((line) => [
		line.launchedOn,
		line.billedTo,
		line.what ?? "—",
		line.material,
	]);
	const total = [`Total do material (${lines.length})`, expected.materialTotal];
	await expectRows(bodyRows(materials), [...lines, total, ...grandTotal]);
}

/** Narrow screens: the same lines, stacked. */
async function expectStacks(page: Page, expected: ExpectedStatement): Promise<void> {
	const commissions = page.getByRole("region", { name: "Comissões" });
	await expect(commissions.getByRole("listitem")).toHaveText(
		expected.commissions.map(commissionStack),
	);
	const materials = page.getByRole("region", { name: "Material a repassar" });
	await expect(materials.getByRole("listitem")).toHaveText(
		expected.materials.map(materialStack),
	);
}

async function expectTotals(page: Page, expected: ExpectedStatement): Promise<void> {
	// Each label appears twice: the card on top and the totals box at the end.
	for (const box of ["first", "last"] as const) {
		await expect(figureOf(page, "Comissões")[box]()).toHaveText(
			expected.commissionTotal,
		);
		await expect(figureOf(page, "Material")[box]()).toHaveText(expected.materialTotal);
		await expect(figureOf(page, "Total a receber")[box]()).toHaveText(expected.total);
	}
}

async function expectPayment(
	page: Page,
	partner: PartnerKey,
	month: string,
): Promise<void> {
	const { badge, when, difference } = expectedPayment(partner, month);
	const box = page.getByRole("region", { name: "Pagamento do repasse" });
	await expect(box).toContainText(badge ?? "");
	await expect(box.getByText(inOrder(when))).toBeVisible();
	if (difference) await expect(box.getByText(inOrder(difference))).toBeVisible();
}

test("the dataset has a transfer in every state", () => {
	const states = PARTNERS.flatMap(({ key }) =>
		MONTHS.map((month) => transferPaid(key, month).status),
	);
	expect(new Set(states)).toEqual(
		new Set(["none", "due", "overdue", "paid", "underpaid", "overpaid"]),
	);
});

for (const { partner, month } of STATEMENTS) {
	test(`statement of Parceira ${partner} in ${month}: every line and total @phone`, async ({
		page,
		isPhone,
	}) => {
		const expected = expectedStatement(partner, month);
		await openStatement(page, partner, month);
		await expect(
			page.getByText(`Mês: ${monthName(month)} · Gerado em 15/03/2027`),
		).toBeVisible();
		await expect(page).toHaveTitle(`Repasse – ${expected.partner} – ${month}`);
		await expectTotals(page, expected);
		await expectPayment(page, partner, month);
		if (isPhone) await expectStacks(page, expected);
		else await expectTables(page, expected);
	});
}

test("statement: the moved appointment, the 0% receipt, the overpayment and the cross-year receipt are in the dataset", () => {
	// Guards the cases the statements above are meant to cover: if the dataset
	// loses one of them, this fails instead of the coverage shrinking silently.
	const lines = (partner: "A" | "B", month: string) => partnerReport(partner, month);
	expect(lines("A", "2027-02").commissions.map((line) => line.key)).toContain(
		"movedPartner",
	);
	expect(lines("B", "2027-03").commissions.map((line) => line.key)).toContain(
		"movedPartner",
	);
	expect(lines("B", "2027-02").materials.map((line) => line.appointment)).toEqual([
		"movedPartner",
	]);
	expect(
		lines("A", "2027-03").commissions.some((line) => line.commissionBps === 0),
	).toBe(true);
	expect(lines("B", "2027-02").commissions.map((line) => line.key)).toContain(
		"overpaid",
	);
	expect(lines("A", "2027-01").commissions.map((line) => line.key)).toContain(
		"lastYear",
	);
});

test("statement: an inactive partner is marked, and a month without movement says so @phone", async ({
	page,
}) => {
	await openStatement(page, "C", "2027-03");
	// The badge sits beside the heading: the heading's name is only the partner's.
	await expect(statementHeading(page, "C")).toHaveAccessibleName(partnerName("C"));
	await expect(
		page.getByRole("main").getByText("Inativo", { exact: true }),
	).toBeVisible();
	await openStatement(page, "B", "2027-01");
	await expect(
		page.getByText("Nada a repassar para Parceira B em janeiro de 2027."),
	).toBeVisible();
	await expect(figureOf(page, "Total a receber")).toHaveText(brl(0));
});

test("statement: a partner id that is not of the clinic is not found", async ({
	page,
	expectProblem,
}) => {
	expectProblem(/HTTP 404: GET .*\/relatorios\/parceiro\?/);
	await page.goto(`${REPORT_PATH}?month=2027-03&partner=nao-existe`);
	await expect(
		page.getByRole("heading", { name: "Página não encontrada" }),
	).toBeVisible();
	// The clinic's header and navigation stay.
	await expect(accountMenu(page)).toBeVisible();
});

const FULL_NAMES = [...new Set(PATIENTS.map((patient) => patient.name))];

test("names: initials on the statement, remembered on the device, never on the overview's address @phone", async ({
	page,
	isPhone,
}) => {
	await openStatement(page, "A", "2027-03");
	await expect(page).not.toHaveURL(/names=/);
	await page.getByRole("switch", { name: "Ocultar nomes dos pacientes" }).click();
	await expect(page.getByText("Pacientes identificados pelas iniciais.")).toBeVisible();
	await expect(page).toHaveURL(/names=initials/);
	const hidden = expectedStatement("A", "2027-03", true);
	if (isPhone) await expectStacks(page, hidden);
	else await expectTables(page, hidden);
	const report = page.getByRole("article");
	await expect(report).toContainText("P. T.");
	// The payer of other revenue keeps its name.
	await expect(report).toContainText(PAYER);
	for (const name of FULL_NAMES) await expect(report).not.toContainText(name);

	// Back at the overview the option leaves the address…
	await page
		.getByLabel("Parceiro", { exact: true })
		.selectOption({ label: "Todos os parceiros" });
	await expect(figureOf(page, "Total a repassar")).toBeVisible();
	await expect(page).not.toHaveURL(/names=/);
	// …and the next report opened from the screen comes with initials again.
	await mainItems(page).filter({ hasText: "Parceira B" }).getByRole("link").click();
	await expect(statementHeading(page, "B")).toBeVisible();
	await expect(page).toHaveURL(/names=initials/);
	await expect(
		page.getByRole("switch", { name: "Ocultar nomes dos pacientes" }),
	).toBeChecked();
	await expect(page.getByRole("article")).not.toContainText("Paciente Teste");
});

function shareText(partner: "A" | "B", month: string): string {
	const report = partnerReport(partner, month);
	return [
		`Repasse – ${partnerName(partner)} – ${monthName(month)}`,
		`Comissões: ${brl(report.commissionTotal)}`,
		`Material: ${brl(report.materialTotal)}`,
		`Total a receber: ${brl(report.total)}`,
	].join("\n");
}

/** The currency's space is a non-breaking one in what the app writes. */
function spaced(text: string): string {
	return text.replace(/\u00a0/g, " ");
}

test("share: without a share sheet the totals are copied, with no patient in them", async ({
	page,
	context,
}) => {
	await context.grantPermissions(["clipboard-read", "clipboard-write"]);
	await openStatement(page, "B", "2027-02");
	await page.getByRole("button", { name: "Compartilhar" }).click();
	await expect(
		page.getByText("Resumo copiado. Cole onde quiser enviar."),
	).toBeVisible();
	const copied = spaced(await page.evaluate(() => navigator.clipboard.readText()));
	expect(copied).toBe(shareText("B", "2027-02"));
	for (const name of FULL_NAMES) expect(copied).not.toContain(name);
});

test("share: the device's share sheet gets the same text and the report's title", async ({
	page,
}) => {
	await page.addInitScript(() => {
		const shared: unknown[] = [];
		Object.assign(window, { sharedByTest: shared });
		Object.defineProperty(navigator, "share", {
			configurable: true,
			value: async (data: unknown) => {
				shared.push(data);
			},
		});
	});
	await openStatement(page, "A", "2027-03");
	await page.getByRole("button", { name: "Compartilhar" }).click();
	const read = () =>
		page.evaluate(
			() =>
				(window as unknown as { sharedByTest: { title: string; text: string }[] })
					.sharedByTest,
		);
	await expect.poll(async () => (await read()).length).toBe(1);
	const [shared] = await read();
	expect(shared.title).toBe("Repasse – Parceira A – 2027-03");
	expect(spaced(shared.text)).toBe(shareText("A", "2027-03"));
});

test("print: the button opens the browser's print once @webkit", async ({ page }) => {
	await page.addInitScript(() => {
		Object.assign(window, { printsByTest: 0 });
		window.print = () => {
			(window as unknown as { printsByTest: number }).printsByTest += 1;
		};
	});
	await openStatement(page, "A", "2027-03");
	await page.getByRole("button", { name: "Imprimir / salvar PDF" }).click();
	const prints = () =>
		page.evaluate(() => (window as unknown as { printsByTest: number }).printsByTest);
	await expect.poll(prints).toBe(1);
});

test("print: on paper the app's chrome is gone and the total comes first @phone @webkit", async ({
	page,
}) => {
	const expected = expectedStatement("A", "2027-03");
	await openStatement(page, "A", "2027-03");
	await page.emulateMedia({ media: "print" });
	for (const name of [
		"minha conta e sair",
		"Registrar",
		"Compartilhar",
		"Imprimir / salvar PDF",
		"Mês anterior",
	]) {
		await expect(page.getByRole("button", { name }).first()).toBeHidden();
	}
	await expect(page.getByRole("navigation").first()).toBeHidden();
	await expect(
		page.getByRole("switch", { name: "Ocultar nomes dos pacientes" }),
	).toBeHidden();
	await expect(page.getByLabel("Parceiro", { exact: true })).toBeHidden();
	await expect(page.getByText("Relatório do parceiro —")).toBeVisible();
	await expect(page.getByText(CLINIC.name, { exact: true }).last()).toBeVisible();
	const summary = `Total a receber: ${expected.total} (comissões ${expected.commissionTotal} + material ${expected.materialTotal})`;
	await expect(page.getByText(inOrder(summary))).toBeVisible();
	// Paper always gets the tables, whatever the screen's width.
	await expectTables(page, expected, true);
});

test("the month detail of the Resumo shows each partner's total and leads to her report @phone", async ({
	page,
}) => {
	const month = "2027-03";
	const rows = expectedOverviewRows(month);
	await page.goto(`/${CLINIC.slug}/resumo/${month}`);
	const transfers = page.getByRole("region", { name: "Repasse por parceiro" });
	await expect(transfers).toBeVisible();
	for (const row of rows) {
		const line = transfers.getByRole("listitem").filter({ hasText: row.name });
		await expect(line).toContainText(brl(row.total).replace(" ", "\u00a0"));
		// The same number as the partner's own report of that month.
		if (row.key !== "none") expect(row.total).toBe(partnerReport(row.key, month).total);
	}
	const total = transfers
		.getByRole("listitem")
		.filter({ hasText: "comissões + material" });
	await expect(total).toContainText(
		brl(monthSummary(month).transferTotal).replace(" ", "\u00a0"),
	);
	await transfers.getByRole("link", { name: /Parceira B/ }).click();
	await expect(statementHeading(page, "B")).toBeVisible();
	await expect(page.getByText(`Mês: ${monthName(month)}`)).toBeVisible();
	await expect(figureOf(page, "Total a receber").first()).toHaveText(
		brl(partnerReport("B", month).total),
	);
});
