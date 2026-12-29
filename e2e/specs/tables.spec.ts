import type { Page } from "@playwright/test";
import { CLINIC, CURRENT_MONTH } from "../model/dataset.ts";
import { expect, test } from "../support/fixtures.ts";
import { layoutProblems } from "../support/layout.ts";
import {
	LONG_NAMES,
	LONG_NAMES_MONTH,
	ORDINARY_NAMES,
} from "../support/long-names-data.ts";
import { figureOf, openScreen, tableRows } from "../support/screen.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * The record tables by width: from 768 to 1023 px, five columns with the rest
 * under the name; names of a hundred letters without a space broken instead of
 * cut; and the rows of cards with the totals. Read-only.
 */

const LONG = `/${WORKSHOPS.longNames.slug}`;
const MONTH = `month=${LONG_NAMES_MONTH}`;

const headers = (page: Page, table: string) =>
	page.getByRole("table", { name: table }).getByRole("columnheader");

const ordinaryRow = (page: Page) =>
	tableRows(page).filter({ hasText: ORDINARY_NAMES.patient });

test.describe("from 768 to 1023 px", () => {
	test.use({ viewport: { width: 768, height: 1024 } });

	test("appointments: five columns, with procedure, partner and invoice under the name", async ({
		page,
	}) => {
		await openScreen(page, `${LONG}/atendimentos?${MONTH}`, "Atendimentos");
		const columns = ["Data", "Paciente", "Valor", "Falta", "Situação"];
		await expect(headers(page, "Atendimentos")).toHaveText(columns);
		await expect(ordinaryRow(page).getByRole("cell")).toHaveText([
			"12/03/2027",
			`${ORDINARY_NAMES.patient}${ORDINARY_NAMES.procedure} · ${ORDINARY_NAMES.partner} · NF a emitir`,
			"R$ 280,00",
			"R$ 140,00",
			"Parcial",
		]);
		// Held together, so a line never ends in "NF a".
		expect(await ordinaryRow(page).textContent()).toContain("NF\u00a0a\u00a0emitir");
		await page.setViewportSize({ width: 1024, height: 768 });
		await expect(headers(page, "Atendimentos")).toHaveCount(9);
		await page.setViewportSize({ width: 767, height: 1024 });
		await expect(page.getByRole("table")).toHaveCount(0);
	});

	test("receipts: procedure and notes under the name, and the row's buttons", async ({
		page,
	}) => {
		await openScreen(page, `${LONG}/recebimentos?${MONTH}`, "Recebimentos");
		await expect(headers(page, "Recebimentos").filter({ hasText: /\S/ })).toContainText(
			["Data", "Paciente / pagador", "Forma", "Valor", "Comissão"],
		);
		const cells = ordinaryRow(page).getByRole("cell");
		await expect(cells.nth(1)).toContainText(ORDINARY_NAMES.procedure);
		await expect(cells.nth(2)).toHaveText(ORDINARY_NAMES.method);
		await expect(
			ordinaryRow(page).getByRole("button", { name: /^Excluir recebimento/ }),
		).toBeInViewport({ ratio: 1 });
		const long = tableRows(page).filter({ hasText: LONG_NAMES.patient });
		await expect(
			long.getByText(LONG_NAMES.notes).filter({ visible: true }),
		).toHaveCount(1);
	});

	test("patients: the WhatsApp number under the guardian", async ({ page }) => {
		await openScreen(page, `${LONG}/pacientes`, "Pacientes");
		await expect(headers(page, "Pacientes")).toHaveText([
			"Nome",
			"Responsável",
			"Nascimento",
			"Últ. atendimento",
			"Próximo retorno",
		]);
		// A title of two lines keeps clear of the frame above it.
		const gap = await headers(page, "Pacientes")
			.filter({ hasText: "Próximo retorno" })
			.evaluate((cell) => {
				const text = document.createRange();
				text.selectNodeContents(cell);
				return text.getBoundingClientRect().top - cell.getBoundingClientRect().top;
			});
		expect(gap).toBeGreaterThanOrEqual(8);
		await expect(ordinaryRow(page).getByRole("cell").nth(1)).toHaveText(
			`${ORDINARY_NAMES.guardian}(11) 98765-4321`,
		);
	});
});

test("no name of a hundred letters makes a screen or a table wider, nor breaks its neighbours' words", async ({
	page,
}) => {
	test.setTimeout(150_000);
	const report = `${LONG}/relatorios/parceiro?${MONTH}`;
	await openScreen(page, report, "Relatório do parceiro");
	const ofPartner = await page
		.getByRole("main")
		.getByRole("link", { name: new RegExp(`^Ver relatório de ${LONG_NAMES.partner}`) })
		.first()
		.getAttribute("href");
	if (!ofPartner) throw new Error("Expected a link to the partner's report.");
	const paths = [
		`${LONG}/atendimentos?${MONTH}`,
		`${LONG}/atendimentos/em-aberto`,
		`${LONG}/recebimentos?${MONTH}`,
		`${LONG}/pacientes`,
		`${LONG}/despesas?${MONTH}`,
		`${LONG}/notas-fiscais?${MONTH}`,
		`${LONG}/resumo/${LONG_NAMES_MONTH}`,
		`${LONG}/fluxo-de-caixa`,
		report,
		ofPartner,
		...["partners", "payers", "procedures", "payment-methods", "chart"].map(
			(tab) => `${LONG}/configuracoes?tab=${tab}`,
		),
	];
	const problems: string[] = [];
	for (const width of [320, 390, 768, 1023, 1024, 1280]) {
		await page.setViewportSize({ width, height: 900 });
		for (const path of paths) {
			await page.goto(path);
			await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
			for (const problem of await layoutProblems(page)) {
				problems.push(`${path} at ${width}: ${problem}`);
			}
		}
	}
	expect(problems).toEqual([]);
});

/** Left edge, top and width of the cards of these totals. */
async function cardsOf(page: Page, labels: string[]) {
	return Promise.all(
		labels.map(async (label) => {
			const card = figureOf(page, label).first().locator("xpath=..");
			const box = await card.boundingBox();
			if (!box) throw new Error(`The card "${label}" must be laid out.`);
			return { left: Math.round(box.x), top: Math.round(box.y), width: box.width };
		}),
	);
}

test("three totals fill the line, or two lines on a phone; two do not stretch", async ({
	page,
}) => {
	const screens = [
		{
			path: "atendimentos",
			heading: "Atendimentos",
			first: "Valor",
			last: "Em aberto",
		},
		{ path: "despesas", heading: "Despesas", first: "Despesas", last: "A pagar" },
	];
	for (const { path, heading, first, last } of screens) {
		await page.setViewportSize({ width: 1280, height: 900 });
		await openScreen(page, `/${CLINIC.slug}/${path}?month=${CURRENT_MONTH}`, heading);
		const frame = await page.getByRole("table").locator("xpath=..").boundingBox();
		if (!frame) throw new Error("The table must be laid out.");
		const [left, right] = await cardsOf(page, [first, last]);
		expect(right?.top).toBe(left?.top);
		// The last card ends where the table does: no gap for a fourth.
		expect(
			Math.abs((right?.left ?? 0) + (right?.width ?? 0) - frame.x - frame.width),
		).toBeLessThanOrEqual(2);

		await page.setViewportSize({ width: 390, height: 844 });
		const [top, bottom] = await cardsOf(page, [first, last]);
		if (path === "despesas") {
			// One short box on a phone: the list comes first.
			expect(bottom?.top).toBe(top?.top);
			continue;
		}
		expect(bottom?.top).toBeGreaterThan(top?.top ?? 0);
		expect(bottom?.left).toBe(top?.left);
		expect(bottom?.width).toBeGreaterThan(2 * (top?.width ?? 0));
	}
	await page.setViewportSize({ width: 1280, height: 900 });
	await openScreen(page, `/${CLINIC.slug}/recebimentos`, "Recebimentos");
	for (const card of await cardsOf(page, ["Recebido", "Comissão"])) {
		expect(card.width).toBeLessThan(300);
	}
});
