import type { Locator, Page, TestInfo } from "@playwright/test";
import { expect } from "@playwright/test";

/*
 * Small readers of what the screens show, by role and text only: the theme and
 * the layout classes are about to change, the words and the structure are not.
 */

type Scope = Page | Locator;

/** The address of a screen of a clinic: `clinicPath("exemplo", "/resumo")`. */
export function clinicPath(slug: string, path = ""): string {
	return `/${slug}${path}`;
}

/**
 * The value written for a label in a description list (the stat cards and the
 * totals are `<dt>label</dt><dd>value</dd>`).
 *
 * Example: `await expect(figureOf(page, "Recebido")).toHaveText("R$ 100,00")`.
 */
export function figureOf(scope: Scope, label: string): Locator {
	return scope
		.getByRole("term")
		.filter({ hasText: new RegExp(`^\\s*${escapeRegExp(label)}\\s*$`) })
		.locator("xpath=following-sibling::dd[1]");
}

export function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Opens an address and waits for the screen's heading: in this router the URL
 * changes before the new screen renders, so the content is what tells.
 *
 * Example: `await openScreen(page, "/exemplo/resumo", "Resumo de 2027")`.
 */
export async function openScreen(
	page: Page,
	path: string,
	heading: string | RegExp,
): Promise<void> {
	await page.goto(path);
	await expect(page.getByRole("heading", { name: heading }).first()).toBeVisible();
}

let namesGiven = 0;

/**
 * A name no other test, project, repetition or retry of this run uses, for a
 * record the test creates: specs must pass when repeated on the same database.
 *
 * Example: `uniqueName(testInfo, "Paciente Novo")` → "Paciente Novo d0-0-3".
 */
export function uniqueName(testInfo: TestInfo, prefix: string): string {
	namesGiven += 1;
	const project = testInfo.project.name.slice(0, 1);
	const run = `${testInfo.repeatEachIndex}-${testInfo.retry}`;
	return `${prefix} ${project}${testInfo.workerIndex}-${run}-${namesGiven}`;
}

/**
 * A titled block of a screen (`<section aria-label>`).
 *
 * Example: `sectionOf(page, "Resultado do mês")`.
 */
export function sectionOf(scope: Scope, title: string): Locator {
	return scope.getByRole("region", { name: title, exact: true });
}

/**
 * The line of a list that starts with `label` and ends with `amount` ("R$ …",
 * so it cannot be the tail of a bigger amount), not with its negative.
 *
 * Example: `await expect(lineOf(section, "(−) Imposto", "R$ 90,00")).toBeVisible()`.
 */
export function lineOf(scope: Scope, label: string, amount: string): Locator {
	const tail = `(?<!-)${loosely(amount)}`;
	const text = new RegExp(`^\\s*${loosely(label)}.*${tail}\\s*$`, "s");
	return scope.getByRole("listitem").filter({ hasText: text });
}

/**
 * The body rows of a screen's record tables (from `md` on), never the header.
 * Only the layout on screen counts: the hidden one is out of the
 * accessibility tree.
 *
 * Example: `await expect(tableRows(page)).toHaveCount(50)`.
 */
export function tableRows(page: Page): Locator {
	return page
		.getByRole("main")
		.getByRole("row")
		.filter({ has: page.getByRole("cell") });
}

/**
 * The records of a screen's lists, in whichever layout is on screen: the
 * cards of a phone (list items) or the rows of a table.
 *
 * Example: `await expect(recordRows(page)).toHaveCount(4)`.
 */
export function recordRows(page: Page): Locator {
	return page.getByRole("main").getByRole("listitem").or(tableRows(page));
}

/**
 * Checks that a record table holds all its columns in its frame: the frame
 * clips what goes past it, so a column too wide would be cut, not scrolled.
 *
 * Example: `await expectTableFits(page.getByRole("table", { name: "Pacientes" }))`.
 */
export async function expectTableFits(table: Locator): Promise<void> {
	const sizes = await table.evaluate((node) => ({
		table: Math.ceil(node.getBoundingClientRect().width),
		scroll: node.scrollWidth,
		frame: node.parentElement?.clientWidth ?? 0,
	}));
	expect(
		Math.max(sizes.table, sizes.scroll),
		`table ${JSON.stringify(sizes)} fits its frame`,
	).toBeLessThanOrEqual(sizes.frame);
}

/**
 * Presses a list's "Mostrar mais" without scrolling to it: scrolling there
 * would bring the next rows by itself (the end of the list in view), and the
 * button would leave the page before the click.
 *
 * Example: `await showMore(page)`.
 */
export async function showMore(page: Page): Promise<void> {
	await page.getByRole("button", { name: "Mostrar mais" }).dispatchEvent("click");
}

/**
 * Scrolls to `target` and lets the browser announce it, as it has long done
 * when a person taps: Playwright scrolls and clicks within one frame.
 */
export async function scrollTo(page: Page, target: Locator): Promise<void> {
	await target.scrollIntoViewIfNeeded();
	await page.evaluate(
		() =>
			new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
	);
}

/** The text as a pattern in which any white space (the app writes "R$" with a no-break space) matches. */
export function loosely(text: string): string {
	return escapeRegExp(text).replace(/\s+/g, "\\s+");
}

/**
 * The texts of a table as the screen shows them: the column headers and, per
 * row, the row header followed by its cells.
 *
 * Example: `const { headers, rows } = await readTable(page.getByRole("table"))`.
 */
export async function readTable(
	table: Locator,
): Promise<{ headers: string[]; rows: string[][] }> {
	const clean = (texts: string[]) =>
		texts.map((text) => text.replace(/\s+/g, " ").trim());
	const headers = clean(await table.getByRole("columnheader").allInnerTexts());
	const rows: string[][] = [];
	for (const row of await table.getByRole("row").all()) {
		const cells = clean(
			await row.getByRole("rowheader").or(row.getByRole("cell")).allInnerTexts(),
		);
		if (cells.length > 0) rows.push(cells);
	}
	return { headers, rows };
}

/**
 * A month field: two lists, "Mês" and "Ano", in a group named by the field's
 * label (the app's `MonthSelect`).
 *
 * Example: `monthField(dialog, "Conta a partir de")`.
 */
export function monthField(scope: Scope, label: string): Locator {
	return scope.getByRole("group", { name: label, exact: true });
}

/**
 * Chooses a month in a month field ("" empties an optional one): the year
 * first, then the month, as a user would.
 *
 * Example: `await pickMonth(dialog, "Conta a partir de", "2027-04")`.
 */
export async function pickMonth(
	scope: Scope,
	label: string,
	month: string,
): Promise<void> {
	const field = monthField(scope, label);
	if (month === "") {
		await field.getByRole("combobox", { name: "Mês" }).selectOption("");
		return;
	}
	await field.getByRole("combobox", { name: "Ano" }).selectOption(month.slice(0, 4));
	await field.getByRole("combobox", { name: "Mês" }).selectOption(month.slice(5, 7));
}

/**
 * Expects the month a month field shows ("2027-03", or "" when empty).
 *
 * Example: `await expectMonth(page, "Ir para o mês", "2027-03")`.
 */
export async function expectMonth(
	scope: Scope,
	label: string,
	month: string,
): Promise<void> {
	const field = monthField(scope, label);
	await expect(field.getByRole("combobox", { name: "Ano" })).toHaveValue(
		month.slice(0, 4),
	);
	await expect(field.getByRole("combobox", { name: "Mês" })).toHaveValue(
		month.slice(5, 7),
	);
}

/**
 * Checks that the screen's table sits inside the page's white panel (the
 * `<main>`), not past its edges.
 *
 * Example: `await expectInsidePanel(page)` on the Fluxo de caixa at 1280 px.
 */
export async function expectInsidePanel(page: Page): Promise<void> {
	const panel = await page.getByRole("main").boundingBox();
	// The table's frame: the table itself may be wider and scroll inside it.
	const table = await page.getByRole("table").locator("xpath=..").boundingBox();
	if (!panel || !table) throw new Error("The panel and the table must be on screen.");
	expect(table.x).toBeGreaterThanOrEqual(panel.x);
	expect(table.x + table.width).toBeLessThanOrEqual(panel.x + panel.width);
}

/**
 * The button of the signed-in user's menu, one per layout: in the sidebar on
 * wide screens, in the header on the others. Its name ends the same for every
 * user; it is also what tells that someone is signed in.
 *
 * Example: `await expect(accountMenu(page)).toBeVisible()`.
 */
export function accountMenu(page: Page): Locator {
	return page.getByRole("button", { name: /: minha conta e sair$/ });
}

/**
 * Chooses "Sair" in the user's menu and answers the question that comes up.
 *
 * Example: `const asking = await askToSignOut(page)`.
 */
export async function askToSignOut(page: Page): Promise<Locator> {
	await accountMenu(page).click();
	await page.getByRole("menuitem", { name: "Sair" }).click();
	const asking = page.getByRole("dialog", { name: "Sair da conta?" });
	await expect(asking).toBeVisible();
	return asking;
}

/** Where the clinic's logo and name are: the header or, on wide screens, the sidebar. */
export function brandArea(page: Page): Locator {
	return page
		.getByRole("banner")
		.or(page.getByRole("navigation", { name: "Navegação principal" }))
		.first();
}

/**
 * Checks that a save was refused because of `field`: marked invalid, with the
 * app's message as its description.
 *
 * Example: `await expectRefused(dialog.getByLabel("Valor"), "Informe o valor.")`.
 */
export async function expectRefused(field: Locator, message: string): Promise<void> {
	await expect(field).toHaveAttribute("aria-invalid", "true");
	await expect(field).toHaveAccessibleDescription(new RegExp(escapeRegExp(message)));
}

/**
 * Expects a button in the danger colour (what deletes, removes or throws away),
 * read from the theme and never written here.
 *
 * Example: `await expectDanger(dialog.getByRole("button", { name: "Excluir" }))`.
 */
export async function expectDanger(button: Locator, isDanger = true): Promise<void> {
	const read = () =>
		button.evaluate((node) => {
			const probe = document.createElement("i");
			probe.style.backgroundColor = "var(--destructive)";
			node.append(probe);
			const danger = getComputedStyle(probe).backgroundColor;
			probe.remove();
			// The pointer or the focus may tint it: compare without the opacity.
			const solid = (color: string) => color.replace(/\s*\/.*\)/, ")");
			return solid(getComputedStyle(node).backgroundColor) === solid(danger);
		});
	await expect.poll(read).toBe(isDanger);
}

/** The app's notices ("Recebimento registrado."), wherever they are. */
export function notices(page: Page): Locator {
	return page.getByRole("region", { name: /^Avisos/ }).getByRole("listitem");
}

/**
 * Expects the notice `text` to be up, and nothing of it over the bottom bar.
 *
 * Example: `await expectNoticeOffTheBar(page, "Recebimento registrado")`.
 */
export async function expectNoticeOffTheBar(page: Page, text: string): Promise<void> {
	const notice = notices(page).filter({ hasText: text });
	await expect(notice).toBeVisible();
	const bar = page.getByRole("navigation", { name: "Navegação principal" });
	await expect
		.poll(async () => {
			const [above, below] = [await notice.boundingBox(), await bar.boundingBox()];
			return above && below ? above.y + above.height <= below.y : false;
		})
		.toBe(true);
}

/**
 * A finger pressed on the middle of `target`, moved by `x` and `y` px and let
 * go, as the touch screen sends it: the browser itself decides whether it
 * scrolls the page. Chromium only.
 *
 * Example: `await swipe(page, card, { x: 80 })`.
 */
export async function swipe(
	page: Page,
	target: Locator,
	{ x = 0, y = 0 }: { x?: number; y?: number },
): Promise<void> {
	const box = await target.boundingBox();
	if (!box) throw new Error("What is swiped must be on screen.");
	const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
	const steps = 8;
	const session = await page.context().newCDPSession(page);
	const touch = (type: "touchStart" | "touchMove" | "touchEnd", part: number) =>
		session.send("Input.dispatchTouchEvent", {
			type,
			touchPoints:
				type === "touchEnd" ? [] : [{ x: from.x + x * part, y: from.y + y * part }],
		});
	await touch("touchStart", 0);
	for (let step = 1; step <= steps; step += 1) await touch("touchMove", step / steps);
	await touch("touchEnd", 1);
	await session.detach();
}
