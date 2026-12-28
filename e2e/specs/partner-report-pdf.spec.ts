import type { Page } from "@playwright/test";
import { CLINIC, PATIENTS, PAYER, type PartnerKey } from "../model/dataset.ts";
import { monthName } from "../model/money.ts";
import { expect, test } from "../support/fixtures.ts";
import {
	type ExpectedStatement,
	expectedStatement,
	openStatement,
} from "../support/partner-report-screen.ts";
import { type PdfText, readPdfText } from "../support/pdf-text.ts";

/*
 * The partner report saved as PDF by the browser (what "Imprimir / salvar PDF"
 * produces), read back as text (support/pdf-text.ts). Read-only on "exemplo".
 *
 * The seeded reports fit one page, so the running head of the following pages
 * ("<parceiro> – <mês>") and "Página 2 de N" are not exercised here.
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
	const totals = [
		`Comissões ${expected.commissionTotal} Material ${expected.materialTotal} Total a receber ${expected.total}`,
	];
	if (commissions.length > 0) {
		totals.push(
			`Total das comissões (${commissions.length}) ${expected.receivedTotal} ${expected.commissionTotal}`,
		);
	}
	if (materials.length > 0) {
		totals.push(`Total do material (${materials.length}) ${expected.materialTotal}`);
	}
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
		expectReport(await printedReport(page), expectedStatement(partner, month));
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
