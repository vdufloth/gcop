import type { Locator, Page } from "@playwright/test";
import { brl, monthName, plain } from "../model/money.ts";
import { expect } from "./fixtures.ts";
import { clinicPath, openScreen, pickMonth } from "./screen.ts";

/*
 * Readers and actions of the fixed-costs screen, shared by its two spec files.
 * Rows are found by the item's name and the line under it (period and standard
 * amount), cells by their accessible name, which also says where the amount
 * comes from ("valor padrão", "valor digitado", "não conta").
 */

const SHORT_MONTHS = [
	"jan",
	"fev",
	"mar",
	"abr",
	"mai",
	"jun",
	"jul",
	"ago",
	"set",
	"out",
	"nov",
	"dez",
];

/** What a month of an item counts, as the model and the specs describe it. */
export interface CostCell {
	amount: number;
	source: "override" | "default" | "none";
}

/** "2027-03" → "mar/27", as the periods under an item's name. */
export function shortMonthYear(month: string): string {
	return `${SHORT_MONTHS[Number(month.slice(5, 7)) - 1]}/${month.slice(2, 4)}`;
}

/** "jan/26 a fev/27", "desde mar/27". */
export function periodText(from: string, until: string | null): string {
	if (until === null) return `desde ${shortMonthYear(from)}`;
	return `${shortMonthYear(from)} a ${shortMonthYear(until)}`;
}

/** The line under an item's name: "Serviços · desde mar/27 · padrão R$ 120,00". */
export function itemDetail(item: {
	category: string | null;
	standard: number | null;
	from: string;
	until: string | null;
}): string {
	const standard =
		item.standard === null ? "sem valor padrão" : `padrão ${brl(item.standard)}`;
	const parts = [item.category, periodText(item.from, item.until), standard];
	return parts.filter(Boolean).join(" · ");
}

/** A cell of the grid as text: the amount without "R$", or a dash. */
export function cellText(cell: CostCell): string {
	return cell.source === "none" ? "—" : plain(cell.amount);
}

/** How a cell is read out: "R$ 100,00, valor padrão", "não conta". */
export function cellLabel(cell: CostCell): string {
	if (cell.source === "none") return "não conta";
	const origin = cell.source === "override" ? "valor digitado" : "valor padrão";
	return `${brl(cell.amount)}, ${origin}`;
}

export async function openFixedCosts(
	page: Page,
	slug: string,
	search = "",
): Promise<void> {
	await openScreen(page, clinicPath(slug, `/custos-fixos${search}`), "Custos fixos");
}

/** The grid row of an item; `detail` tells apart two rows of the same name. */
export function costRow(page: Page, description: string, detail = ""): Locator {
	const row = page.getByRole("row").filter({ hasText: description });
	return detail === "" ? row : row.filter({ hasText: detail });
}

/** The button of one month of a grid row ("<item>, março de 2027: …. Alterar"). */
export function monthCell(row: Locator, month: string): Locator {
	return row.getByRole("button", { name: new RegExp(`, ${monthName(month)}: `) });
}

/** Checks the twelve months and the total of a grid row. */
export async function expectRowCells(row: Locator, cells: CostCell[]): Promise<void> {
	const total = cells.reduce((sum, cell) => sum + cell.amount, 0);
	await expect(row.getByRole("cell")).toHaveText([
		...cells.map(cellText),
		plain(total),
	]);
}

/** Twelve cells of a year: `amount` from `first` to `last` (1 to 12), dashes elsewhere. */
export function cellsBetween(amount: number, first: number, last = 12): CostCell[] {
	return Array.from({ length: 12 }, (_, index): CostCell => {
		const counts = index + 1 >= first && index + 1 <= last;
		return counts ? { amount, source: "default" } : { amount: 0, source: "none" };
	});
}

export interface NewCost {
	description: string;
	category?: string;
	/** As typed: "100", "1.234,56". Empty: no standard amount. */
	standard?: string;
	/** "Conta a partir de"; absent: the month the form proposes (the current one). */
	from?: string;
}

/** Fills the item dialog, which must be open; absent fields keep what the form shows. */
export async function fillCost(dialog: Locator, cost: Partial<NewCost>): Promise<void> {
	if (cost.description !== undefined) {
		await dialog.getByLabel("Descrição").fill(cost.description);
	}
	if (cost.category !== undefined) {
		await dialog.getByLabel("Categoria").fill(cost.category);
	}
	if (cost.standard !== undefined) {
		await dialog.getByLabel("Valor padrão por mês").fill(cost.standard);
	}
	if (cost.from !== undefined) {
		await pickMonth(dialog, "Conta a partir de", cost.from);
	}
}

/**
 * Creates an item through "Novo custo" and waits for it on the screen. Every
 * test of the workshop makes its own item this way: the screen accepts a first
 * month in the past, which is what gives an item "history".
 *
 * Example: `await createCost(page, { description: name, standard: "100", from: "2026-01" })`.
 */
export async function createCost(page: Page, cost: NewCost): Promise<void> {
	await page.getByRole("button", { name: "Novo custo" }).click();
	const dialog = page.getByRole("dialog", { name: "Novo custo fixo" });
	await fillCost(dialog, cost);
	await dialog.getByRole("button", { name: "Salvar" }).click();
	await expect(dialog).toBeHidden();
	// The grid and the phone list are both in the page; only one of them shows.
	const shown = page.getByText(cost.description).filter({ visible: true });
	await expect(shown.first()).toBeVisible();
}

/** Opens the item dialog by the pencil of a row or line; answers the dialog. */
export async function openCostEditor(scope: Locator): Promise<Locator> {
	await scope.getByRole("button", { name: /^Editar / }).click();
	const dialog = scope.page().getByRole("dialog", { name: "Editar custo fixo" });
	await expect(dialog).toBeVisible();
	return dialog;
}
