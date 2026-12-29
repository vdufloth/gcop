import type { Page } from "@playwright/test";
import { monthSummary } from "../model/calculator.ts";
import { CLINIC, PATIENTS, PAYER, type PartnerKey } from "../model/dataset.ts";
import { brl, monthName } from "../model/money.ts";
import { expect, test } from "../support/fixtures.ts";
import {
	type ExpectedStatement,
	expectedOverviewRows,
	expectedPayment,
	expectedStatement,
	openOverview,
	openStatement,
} from "../support/partner-report-screen.ts";
import {
	countImages,
	keepLastRows,
	type PdfText,
	readPdfText,
} from "../support/pdf-text.ts";
import { clinicPath } from "../support/screen.ts";
import { LONG_STATEMENT } from "../support/transfer-data.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * The partner report saved as PDF by the browser (what "Imprimir / salvar PDF"
 * produces), read back as text (support/pdf-text.ts). Read-only on "exemplo".
 * The one of three pages, with a logo, is of "oficina-repasses", which the
 * tests here only read too.
 */

/** A4 in points, as Chromium writes it. */
const A4 = { width: 595, height: 842 };

/** What only the screen has: none of it may reach the paper. */
const SCREEN_ONLY = [
	"Sair",
	"Usuária Teste",
	"Configurações",
	"Atendimentos",
	"Início",
	"Compartilhar",
	"Imprimir",
	"Ocultar nomes",
	"Todos os parceiros",
	"Mês atual",
];

async function printedReport(page: Page): Promise<PdfText> {
	return readPdfText(await page.pdf({ format: "A4", preferCSSPageSize: true }));
}

/**
 * Text without any spacing: the PDF places words and table cells one by one,
 * so where its spaces fall is layout, not content.
 */
function dense(text: string): string {
	return text.replace(/\s+/g, "");
}

function expectPrinted(printed: string, expected: string): void {
	expect(dense(printed), `the PDF says "${expected}"`).toContain(dense(expected));
}

function rowsOf(expected: ExpectedStatement): string[] {
	const commissions = expected.commissions.map((line) =>
		[
			line.receivedOn,
			line.billedTo,
			line.what ?? "—",
			line.launchedOn,
			line.received,
			line.rate,
			line.commission,
		].join(" "),
	);
	const materials = expected.materials.map((line) =>
		[line.launchedOn, line.billedTo, line.what ?? "—", line.material].join(" "),
	);
	return [...commissions, ...materials];
}

function headOf(expected: ExpectedStatement): string[] {
	const { total, commissionTotal, materialTotal } = expected;
	return [
		CLINIC.name,
		`Relatório do parceiro — ${expected.partner}`,
		`Mês: ${monthName(expected.month)} · Gerado em 15/03/2027`,
		`Total a receber: ${total} (comissões ${commissionTotal} + material ${materialTotal})`,
	];
}

function totalsOf(expected: ExpectedStatement): string[] {
	const { commissions, materials } = expected;
	const totals: string[] = [];
	if (commissions.length > 0) {
		totals.push(
			`Total das comissões (${commissions.length}) ${expected.receivedTotal} ${expected.commissionTotal}`,
		);
	}
	if (materials.length > 0) {
		totals.push(`Total do material (${materials.length}) ${expected.materialTotal}`);
	}
	if (materials.length === 0 && commissions.length > 0) {
		totals.push("Material a repassar: nenhum no mês R$ 0,00");
	}
	// The last thing the report says, with or without material.
	totals.push(`Total a receber ${expected.total}`);
	return totals;
}

function expectReport(pdf: PdfText, expected: ExpectedStatement): void {
	expect(pdf.title).toBe(`Repasse – ${expected.partner} – ${expected.month}`);
	expect(Math.round(pdf.size.width)).toBe(A4.width);
	expect(Math.round(pdf.size.height)).toBe(A4.height);
	expect(pdf.pages).toHaveLength(1);
	const [printed] = pdf.pages;
	const said = [...headOf(expected), ...rowsOf(expected), ...totalsOf(expected)];
	for (const text of [...said, "Página 1 de 1"]) expectPrinted(printed, text);
	for (const text of SCREEN_ONLY) expect(printed).not.toContain(text);
	const end = dense(printed).lastIndexOf(dense("Total a receber"));
	expect(end, "the total comes last").toBeGreaterThan(
		dense(printed).lastIndexOf(dense("Material a repassar")),
	);
	// The first page does not repeat whose report it is on top: only the next ones would.
	expect(dense(printed)).not.toContain(
		dense(`${expected.partner} – ${monthName(expected.month)}`),
	);
}

const PRINTED: { partner: PartnerKey; month: string }[] = [
	{ partner: "A", month: "2027-03" },
	{ partner: "B", month: "2027-02" },
];

for (const { partner, month } of PRINTED) {
	test(`PDF of Parceira ${partner} in ${month}: one A4 page with the report and nothing of the app @phone`, async ({
		page,
	}) => {
		await openStatement(page, partner, month);
		const pdf = await printedReport(page);
		expectReport(pdf, expectedStatement(partner, month));
		expectPrinted(pdf.pages[0], expectedPayment(partner, month).paper);
	});
}

test("PDF with hidden names: initials only, the payer keeps its name", async ({
	page,
}) => {
	await openStatement(page, "A", "2027-03");
	await page.getByRole("switch", { name: "Ocultar nomes dos pacientes" }).click();
	await expect(page.getByText("Pacientes identificados pelas iniciais.")).toBeVisible();
	const pdf = await printedReport(page);
	expectReport(pdf, expectedStatement("A", "2027-03", true));
	const [printed] = pdf.pages;
	expectPrinted(printed, "Pacientes identificados pelas iniciais.");
	expectPrinted(printed, "P. T.");
	expectPrinted(printed, PAYER);
	for (const patient of PATIENTS)
		expect(dense(printed)).not.toContain(dense(patient.name));
});

test("PDF of a month without movement says there is nothing to transfer", async ({
	page,
}) => {
	await openStatement(page, "B", "2027-01");
	const pdf = await printedReport(page);
	expect(pdf.pages).toHaveLength(1);
	expectPrinted(pdf.pages[0], "Nada a repassar para Parceira B em janeiro de 2027.");
	expectPrinted(
		pdf.pages[0],
		"Total a receber: R$ 0,00 (comissões R$ 0,00 + material R$ 0,00)",
	);
});

test("PDF of every partner: one A4 page, a line each with its payment @phone", async ({
	page,
}) => {
	const month = "2027-02";
	await openOverview(page, month);
	const pdf = await printedReport(page);
	expect(pdf.pages).toHaveLength(1);
	const [printed] = pdf.pages;
	const summary = monthSummary(month);
	expectPrinted(printed, "Vencido há 5 dias, ainda não pago.");
	const said = [
		CLINIC.name,
		"Repasses aos parceiros",
		`Mês: ${monthName(month)} · Gerado em 15/03/2027`,
		`Total ${brl(summary.commission)} ${brl(summary.material)} ${brl(summary.transferTotal)}`,
		"Página 1 de 1",
		...expectedOverviewRows(month).flatMap((row) => {
			const amounts = [row.name, row.commission, row.material, row.total].map((each) =>
				typeof each === "number" ? brl(each) : each,
			);
			const payment = row.key === "none" ? null : expectedPayment(row.key, month);
			const paid = payment?.overviewPaper ?? payment?.paper ?? "";
			return [`${amounts.join(" ")} ${paid}`];
		}),
	];
	for (const text of said) expectPrinted(printed, text);
	for (const text of [...SCREEN_ONLY, "Ver relatório", "Registrar"]) {
		expect(printed).not.toContain(text);
	}
});

test("a statement of three pages: every row once, the heads repeated, the totals with rows and the logo", async ({
	page,
}) => {
	const { partner, month, lines, commission, material } = LONG_STATEMENT;
	await page.goto(
		clinicPath(WORKSHOPS.transfers.slug, `/relatorios/parceiro?month=${month}`),
	);
	await page.getByLabel("Parceiro", { exact: true }).selectOption({ label: partner });
	await expect(page.getByRole("heading", { level: 2, name: partner })).toBeVisible();
	const bytes = await page.pdf({ format: "A4", preferCSSPageSize: true });
	const { pages } = readPdfText(bytes);
	expect(pages).toHaveLength(3);

	// The logo, drawn once: the letterhead is of the first page.
	expect(countImages(bytes)).toBe(1);
	const whose = `${partner} – ${monthName(month)}`;
	pages.forEach((text, at) => {
		expectPrinted(text, `Página ${at + 1} de ${pages.length}`);
		expect(dense(text).includes(dense(whose)), `page ${at + 1} says whose it is`).toBe(
			at > 0,
		);
		// Whatever page has rows has the names of its columns.
		const rowsHere = dense(text).split("PacienteTeste").length - 1;
		expect(rowsHere, `page ${at + 1} has rows of a table`).toBeGreaterThan(1);
		expect(dense(text)).toMatch(/(Recebidoem|Atendidoem)Paciente/);
	});
	const all = dense(pages.join(" "));
	expect(all.split("PacienteTeste").length - 1).toBe(2 * lines);
	const last = pages.at(-1) ?? "";
	expectPrinted(last, `Total do material (${lines}) ${brl(lines * material)}`);
	expectPrinted(last, `Total a receber ${brl(lines * (commission + material))}`);
});

test("every partner on two pages: the total never alone on the last one", async ({
	page,
}) => {
	await page.goto(
		clinicPath(WORKSHOPS.transfers.slug, "/relatorios/parceiro?month=2026-10"),
	);
	const body = page.locator("article.paper-sheet tbody");
	await expect(body).toBeAttached();
	const rows = await body.evaluate((node) => node.childElementCount);
	// One line less each time, until everything fits one page.
	for (let left = rows; left > 2; left -= 1) {
		const { pages } = await printedReport(page);
		const last = dense(pages.at(-1) ?? "");
		expect(last, `${left} rows`).toContain("Total");
		expect(last.split("Parceira").length - 1, `${left} rows`).toBeGreaterThan(1);
		await keepLastRows(body, left - 1);
	}
});
