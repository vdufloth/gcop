import type { Locator, Page } from "@playwright/test";
import {
	daysFromToday,
	monthSummary,
	openCharges,
	type UpcomingVisitModel,
	upcomingVisits,
} from "../model/calculator.ts";
import {
	APPOINTMENTS,
	CLINIC,
	CURRENT_MONTH,
	FOLLOW_UP_ALERT_DAYS,
	PATIENTS,
	PAYER,
	TODAY,
} from "../model/dataset.ts";
import { brDate, brl } from "../model/money.ts";
import {
	createAppointment,
	openReady,
	receiptDialog,
} from "../support/appointment-screens.ts";
import { expect, test } from "../support/fixtures.ts";
import {
	HOME_ALERT_DAYS,
	HOME_EXPENSE,
	HOME_INACTIVE_PATIENT,
	HOME_PARTNER,
} from "../support/home-data.ts";
import {
	LATE_CHARGE,
	LONG_PARTNER,
	TWIN_CHARGE,
	TWINS,
} from "../support/homonym-data.ts";
import { registerRevenue } from "../support/revenue-screen.ts";
import {
	figureOf,
	openScreen,
	sectionOf,
	swipe,
	uniqueName,
} from "../support/screen.ts";
import { brandClinic, DEFAULT_THEME, THEMES } from "../support/theme-clinics.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * The home: four figures, who comes next and what is still to be received,
 * against the independent calculator. Only the last tests write, in a
 * workshop of their own.
 */

const HOME = `/${CLINIC.slug}`;
const UPCOMING = "Próximos atendimentos";
const CHARGES = "Cobranças em aberto";

/** The first rows of a list of the home that this screen shows. */
function shownRows<T>(page: Page, all: T[]): T[] {
	const phone = (page.viewportSize()?.width ?? 0) < 768;
	return all.slice(0, phone ? 3 : 5);
}

const rowsOf = (page: Page, title: string): Locator =>
	sectionOf(page, title).getByRole("listitem");

const contextOf = (page: Page, label: string): Locator =>
	figureOf(page, label).locator("xpath=following-sibling::dd[1]");

function nameOf(key: string): string {
	const patient = PATIENTS.find((each) => each.key === key);
	if (!patient)
		throw new Error(`Unknown patient "${key}"; expected a key of PATIENTS.`);
	return patient.name;
}

async function expectVisit(row: Locator, visit: UpcomingVisitModel): Promise<void> {
	await expect(row).toContainText(nameOf(visit.patient));
	await expect(row).toContainText(visit.date.slice(8));
	if (visit.date === TODAY) await expect(row).toContainText("Hoje");
	if (!visit.followUp) return;
	await expect(row).toContainText("Retorno");
	await expect(row).toContainText(
		visit.followUp.status === "scheduled" ? "Agendado" : "Não agendado",
	);
}

test.describe("the four figures", () => {
	test("show the month, who comes and what is owed @phone", async ({ page }) => {
		const month = monthSummary(CURRENT_MONTH);
		const visits = upcomingVisits();
		const { charges, total } = openCharges();
		const appointments = APPOINTMENTS.filter(({ date }) =>
			date.startsWith(CURRENT_MONTH),
		);
		await openScreen(page, HOME, "Início");
		await expect(figureOf(page, "Lucro líquido")).toHaveText(brl(month.netProfit));
		await expect(contextOf(page, "Lucro líquido")).toHaveText("em março");
		await expect(figureOf(page, "Atendimentos")).toHaveText(
			String(appointments.length),
		);
		await expect(contextOf(page, "Atendimentos")).toHaveText("em março");
		await expect(figureOf(page, UPCOMING)).toHaveText(String(visits.length));
		expect(visits.filter((visit) => visit.date === TODAY)).toHaveLength(1);
		await expect(contextOf(page, UPCOMING)).toHaveText("1 é hoje");
		await expect(figureOf(page, CHARGES)).toHaveText(brl(total));
		expect(charges.filter((charge) => charge.overdue)).toHaveLength(1);
		await expect(contextOf(page, CHARGES)).toHaveText("1 atrasada");
	});

	test("lead to their screens from anywhere on the card, with one link each @phone", async ({
		page,
	}) => {
		const destinations = [
			["Lucro líquido", `${HOME}/resumo/${CURRENT_MONTH}`, "Resumo de março de 2027"],
			["Atendimentos", `${HOME}/atendimentos`, "Atendimentos"],
			[UPCOMING, `${HOME}/atendimentos/proximos`, UPCOMING],
			[CHARGES, `${HOME}/atendimentos/em-aberto`, "Em aberto"],
		] as const;
		for (const [label, path, heading] of destinations) {
			await openReady(page, HOME, "Início");
			const figures = sectionOf(page, "Indicadores");
			await expect(figures.getByRole("link")).toHaveCount(destinations.length);
			// The figure is not the link's text: the press lands on the card.
			const box = await figureOf(page, label).boundingBox();
			if (!box) throw new Error(`The figure "${label}" must be on screen.`);
			await page.mouse.click(box.x + box.width - 4, box.y + box.height / 2);
			await expect(
				page.getByRole("heading", { name: heading, exact: true, level: 1 }),
			).toBeVisible();
			expect(new URL(page.url()).pathname).toBe(path);
		}
	});

	test("have one size and fit their cards, however large the amounts @phone", async ({
		page,
	}) => {
		const slug = WORKSHOPS.home.slug;
		await openScreen(page, `/${slug}`, "Início");
		await expect(figureOf(page, "Lucro líquido")).toHaveText(brl(-HOME_EXPENSE));
		for (const width of [320, 390, 768, 1280]) {
			await page.setViewportSize({ width, height: 800 });
			const figures = await sectionOf(page, "Indicadores")
				.getByRole("definition")
				.evaluateAll((nodes) =>
					nodes
						.filter((node) => node.previousElementSibling?.tagName === "DT")
						.map((node) => ({
							size: getComputedStyle(node).fontSize,
							cut: node.scrollWidth > node.clientWidth,
						})),
				);
			expect(figures, `at ${width}`).toHaveLength(4);
			expect(
				figures.some((figure) => figure.cut),
				`cut at ${width}`,
			).toBe(false);
			expect(new Set(figures.map((figure) => figure.size)).size).toBe(1);
			// Nor do the rows of the lists push the page sideways.
			expect(
				await page.evaluate(
					() => document.documentElement.scrollWidth - window.innerWidth,
				),
			).toBeLessThanOrEqual(0);
		}
	});
});

test.describe("the month of the first two figures", () => {
	const cardOf = (page: Page, label: string): Locator =>
		figureOf(page, label).locator("xpath=..");

	/** Both figures are of `month`, and the other two did not move. */
	async function expectFigures(page: Page, month: string, said: string): Promise<void> {
		const count = APPOINTMENTS.filter(({ date }) => date.startsWith(month)).length;
		await expect(contextOf(page, "Lucro líquido")).toHaveText(said);
		await expect(contextOf(page, "Atendimentos")).toHaveText(said);
		await expect(figureOf(page, "Lucro líquido")).toHaveText(
			brl(monthSummary(month).netProfit),
		);
		await expect(figureOf(page, "Atendimentos")).toHaveText(String(count));
		await expect(figureOf(page, UPCOMING)).toHaveText(String(upcomingVisits().length));
		await expect(figureOf(page, CHARGES)).toHaveText(brl(openCharges().total));
	}

	/** One tap, as a person gives it: Chromium makes no click of one that comes right after a swipe. */
	async function tapInto(page: Page, label: string, heading: string): Promise<void> {
		await page.waitForTimeout(350);
		await cardOf(page, label).tap();
		await expect(
			page.getByRole("heading", { name: heading, exact: true, level: 1 }),
		).toBeVisible();
	}

	test("turns with a finger, back and up to the current one @phone-only", async ({
		page,
	}) => {
		await openReady(page, HOME, "Início");
		const profit = cardOf(page, "Lucro líquido");
		const appointments = cardOf(page, "Atendimentos");
		// Nothing after the current month, and a short drag is no step.
		await swipe(page, profit, { x: -90 });
		await swipe(page, profit, { x: 25 });
		await expectFigures(page, CURRENT_MONTH, "em março");
		await swipe(page, profit, { x: 90 });
		await expectFigures(page, "2027-02", "em fevereiro");
		await swipe(page, appointments, { x: 90 });
		await expectFigures(page, "2027-01", "em janeiro");
		await swipe(page, profit, { x: 90 });
		await expectFigures(page, "2026-12", "dez/26");
		await swipe(page, appointments, { x: -90 });
		await expectFigures(page, "2027-01", "em janeiro");
		// The other cards do not take the gesture, and no drag opened a screen.
		await swipe(page, cardOf(page, CHARGES), { x: 90 });
		await expectFigures(page, "2027-01", "em janeiro");
		expect(new URL(page.url()).pathname).toBe(HOME);
	});

	test("quick turns add up, and leave the figures of the last one @phone-only", async ({
		page,
	}) => {
		await openReady(page, HOME, "Início");
		const profit = cardOf(page, "Lucro líquido");
		for (let turn = 0; turn < 3; turn += 1) await swipe(page, profit, { x: 90 });
		await expectFigures(page, "2026-12", "dez/26");
	});

	test("a finger going up over the cards scrolls the page @phone-only", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 420 });
		await openReady(page, HOME, "Início");
		await swipe(page, cardOf(page, "Lucro líquido"), { x: 30, y: -120 });
		await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(40);
		await expectFigures(page, CURRENT_MONTH, "em março");
	});

	test("the cards open the month shown, and the home opens on the current one @phone-only", async ({
		page,
	}) => {
		await openReady(page, HOME, "Início");
		await swipe(page, cardOf(page, "Lucro líquido"), { x: 90 });
		await expectFigures(page, "2027-02", "em fevereiro");
		await tapInto(page, "Lucro líquido", "Resumo de fevereiro de 2027");
		await page.goBack();
		await expectFigures(page, CURRENT_MONTH, "em março");
		await swipe(page, cardOf(page, "Atendimentos"), { x: 90 });
		await expectFigures(page, "2027-02", "em fevereiro");
		await tapInto(page, "Atendimentos", "Atendimentos");
		expect(new URL(page.url()).searchParams.get("month")).toBe("2027-02");
	});

	test("the keyboard opens a card right after a swipe @phone-only", async ({
		page,
	}) => {
		await openReady(page, HOME, "Início");
		await swipe(page, cardOf(page, "Lucro líquido"), { x: 90 });
		await page.getByRole("link", { name: "Lucro líquido" }).press("Enter");
		await expect(
			page.getByRole("heading", { name: "Resumo de fevereiro de 2027", level: 1 }),
		).toBeVisible();
	});

	test("'Início' pressed on the home goes back to the current month @phone", async ({
		page,
	}) => {
		await openReady(page, HOME, "Início");
		await page.getByRole("button", { name: "Mês anterior" }).press("Enter");
		await expectFigures(page, "2027-02", "em fevereiro");
		await page
			.getByRole("navigation")
			.getByRole("link", { name: "Início" })
			.filter({ visible: true })
			.click();
		await expectFigures(page, CURRENT_MONTH, "em março");
	});

	test("the dots are a sign for the finger: not on paper @phone-only", async ({
		page,
	}) => {
		await openReady(page, HOME, "Início");
		const dots = sectionOf(page, "Indicadores").locator("> [aria-hidden='true']");
		await expect(dots).toBeVisible();
		await page.emulateMedia({ media: "print" });
		await expect(dots).toBeHidden();
	});

	test("turns with the arrows on a computer, also from the keyboard", async ({
		page,
	}) => {
		await openReady(page, HOME, "Início");
		const figures = sectionOf(page, "Indicadores");
		const previous = figures.getByRole("button", { name: "Mês anterior" });
		const next = figures.getByRole("button", { name: "Próximo mês" });
		await expect(next).toHaveCount(0);
		await previous.click();
		await expectFigures(page, "2027-02", "em fevereiro");
		await expect(figures.locator("p[aria-live]")).toContainText(
			"fevereiro de 2027: lucro líquido",
		);
		await previous.press("Enter");
		await expectFigures(page, "2027-01", "em janeiro");
		await next.press("Enter");
		await next.press("Enter");
		await expectFigures(page, CURRENT_MONTH, "em março");
		// The arrow that went away leaves the focus on the other.
		await expect(next).toHaveCount(0);
		await expect(previous).toBeFocused();
	});

	test("the arrows are out of sight on a phone, and found by the keyboard @phone-only", async ({
		page,
	}) => {
		await openReady(page, HOME, "Início");
		const previous = page.getByRole("button", { name: "Mês anterior" });
		expect((await previous.boundingBox())?.width).toBeLessThanOrEqual(1);
		await previous.press("Enter");
		await expectFigures(page, "2027-02", "em fevereiro");
	});

	test("one that does not come leaves the figures as they were, and says so", async ({
		page,
		expectProblem,
	}) => {
		expectProblem(/request failed: GET/);
		await openReady(page, HOME, "Início");
		await page.route("**/_serverFn/**", (route) => route.abort("failed"));
		await page.getByRole("button", { name: "Mês anterior" }).click();
		await expect(
			page.getByText("Não foi possível abrir o mês. Tente de novo."),
		).toBeVisible();
		await expectFigures(page, CURRENT_MONTH, "em março");
		await page.unroute("**/_serverFn/**");
		await page.getByRole("button", { name: "Mês anterior" }).click();
		await expectFigures(page, "2027-02", "em fevereiro");
	});

	test("one that fails late does not undo a later step", async ({
		page,
		expectProblem,
	}) => {
		expectProblem(/request failed: GET/);
		await openReady(page, HOME, "Início");
		let fail = () => {};
		const held = new Promise<void>((resolve) => {
			fail = resolve;
		});
		let asked = 0;
		await page.route("**/_serverFn/**", async (route) => {
			asked += 1;
			if (asked > 1) return route.continue();
			await held;
			await route.abort("failed");
		});
		const previous = page.getByRole("button", { name: "Mês anterior" });
		await previous.click();
		await expect.poll(() => asked).toBe(1);
		await previous.click();
		await expectFigures(page, "2027-01", "em janeiro");
		const failed = page.waitForEvent("requestfailed");
		fail();
		await failed;
		await expectFigures(page, "2027-01", "em janeiro");
		await expect(page.getByText("Não foi possível abrir o mês.")).toHaveCount(0);
	});
});

test("the date and the shortcuts come with the title on a wide screen", async ({
	page,
}) => {
	await openScreen(page, HOME, "Início");
	await expect(page.getByText("Segunda-feira, 15 de março")).toBeVisible();
	await page.getByRole("main").getByRole("link", { name: "Novo atendimento" }).click();
	await expect(page.getByRole("heading", { name: "Novo atendimento" })).toBeVisible();
});

test.describe("upcoming visits", () => {
	test("the home lists the first ones and leads to all @phone", async ({ page }) => {
		const visits = upcomingVisits();
		await openScreen(page, HOME, "Início");
		const section = sectionOf(page, UPCOMING);
		await expect(section).toContainText(
			`Mostrando próximos ${FOLLOW_UP_ALERT_DAYS} dias`,
		);
		const shown = shownRows(page, visits);
		await expect(rowsOf(page, UPCOMING)).toHaveCount(shown.length);
		for (const [index, visit] of shown.entries()) {
			await expectVisit(rowsOf(page, UPCOMING).nth(index), visit);
		}
		// Overdue follow-ups are the menu's business now.
		await expect(page.getByRole("main")).not.toContainText("Retornos atrasados");

		await section.getByRole("link", { name: /^Ver todos/ }).click();
		await expect(page.getByRole("heading", { name: UPCOMING, level: 1 })).toBeVisible();
		await expect(page.getByRole("main")).toContainText(
			`Mostrando próximos ${FOLLOW_UP_ALERT_DAYS} dias`,
		);
		const rows = page.getByRole("main").getByRole("listitem");
		await expect(rows).toHaveCount(visits.length);
		for (const [index, visit] of visits.entries()) {
			await expectVisit(rows.nth(index), visit);
		}
		await expect(rows.last().getByRole("link", { name: /^WhatsApp/ })).toHaveAttribute(
			"href",
			"https://wa.me/5511987654321",
		);
		await rows.first().getByRole("link").first().click();
		await expect(
			page.getByRole("heading", {
				name: nameOf(visits[0]?.patient ?? ""),
				level: 1,
			}),
		).toBeVisible();
	});

	test("follow the clinic's own number of days, one visit per patient and day @phone", async ({
		page,
	}) => {
		const slug = WORKSHOPS.home.slug;
		await openScreen(page, `/${slug}`, "Início");
		await expect(figureOf(page, UPCOMING)).toHaveText("3");
		// 15/03 and 3 days.
		await expect(contextOf(page, UPCOMING)).toHaveText("até 18/03");
		const tip = `Mostrando próximos ${HOME_ALERT_DAYS} dias`;
		await expect(sectionOf(page, UPCOMING)).toContainText(tip);
		const rows = rowsOf(page, UPCOMING);
		await expect(rows).toHaveCount(3);
		// The appointment stands for the follow-up of the same day.
		await expect(rows.first()).toContainText("Quarta-feira · Limpeza");
		await expect(rows.first()).toContainText(HOME_PARTNER);
		await expect(rows.nth(1)).toContainText("Quinta-feira · Retorno");
		await expect(rows.nth(1).getByText("Inativo", { exact: true })).toHaveCount(0);
		// A deactivated patient's open follow-up says so, here and on the full list.
		await expect(rows.last()).toContainText(HOME_INACTIVE_PATIENT);
		await expect(rows.last().getByText("Inativo", { exact: true })).toBeVisible();

		await openScreen(page, `/${slug}/atendimentos/proximos`, UPCOMING);
		await expect(page.getByRole("main")).toContainText(tip);
		const all = page.getByRole("main").getByRole("listitem");
		await expect(all.last().getByText("Inativo", { exact: true })).toBeVisible();
		// The appointment keeps the contact of the follow-up it stands for.
		await expect(
			all.first().getByRole("link", {
				name: "WhatsApp do atendimento de Paciente Teste (Resp. Responsável Um)",
			}),
		).toHaveAttribute("href", "https://wa.me/5511987654321");
		// The partner's name is whole, also where the row is narrow.
		const partner = all.first().getByText(HOME_PARTNER, { exact: true });
		expect(await partner.evaluate((name) => name.scrollWidth <= name.clientWidth)).toBe(
			true,
		);
		await all.first().getByRole("link").first().click();
		await expect(page.getByRole("heading", { name: "Previsto" })).toBeVisible();
	});
});

test("the home lists the open charges, late first, with the total of the full view @phone", async ({
	page,
}) => {
	const { charges, total } = openCharges();
	await openScreen(page, HOME, "Início");
	const rows = rowsOf(page, CHARGES);
	const shown = shownRows(page, charges);
	await expect(rows).toHaveCount(shown.length);
	for (const [index, charge] of shown.entries()) {
		const row = rows.nth(index);
		const days = daysFromToday(charge.date);
		await expect(row).toContainText(charge.patient ? nameOf(charge.patient) : PAYER);
		await expect(row).toContainText(brl(charge.amount));
		await expect(row).toContainText(
			charge.overdue
				? `Atrasada há ${-days} dias`
				: `${days < 0 ? "Desde" : "Para"} ${brDate(charge.date)}`,
		);
		await expect(
			row.getByRole("button", { name: charge.patient ? /^Receber/ : /^Recebi/ }),
		).toBeVisible();
	}
	await sectionOf(page, CHARGES)
		.getByRole("link", { name: `Ver as ${charges.length}` })
		.click();
	await expect(figureOf(page, "A receber")).toHaveText(brl(total));
});

test("on paper a phone lists all it leaves out of the screen @phone-only", async ({
	page,
}) => {
	const all = Math.min(openCharges().charges.length, 5);
	expect(all).toBeGreaterThan(3);
	await openScreen(page, HOME, "Início");
	const shown = rowsOf(page, CHARGES).filter({ visible: true });
	await expect(shown).toHaveCount(3);
	await page.emulateMedia({ media: "print" });
	await expect(shown).toHaveCount(all);
});

test("the rows of the two lists line up side by side", async ({ page }) => {
	await openScreen(page, HOME, "Início");
	const topsOf = async (title: string) =>
		rowsOf(page, title).evaluateAll((rows) =>
			rows.map((row) => Math.round(row.getBoundingClientRect().top)),
		);
	const upcoming = await topsOf(UPCOMING);
	expect(upcoming.length).toBeGreaterThan(1);
	expect((await topsOf(CHARGES)).slice(0, upcoming.length)).toEqual(upcoming);
});

test.describe("narrow rows and homonyms", () => {
	const HOMONYMS = `/${WORKSHOPS.homonyms.slug}`;
	const widths = [360, 375, 390];

	/** Every theme on this page, one after the other, with its fonts. */
	async function inEachTheme(page: Page, check: (theme: string) => Promise<void>) {
		for (const { id } of THEMES) {
			await page.evaluate((theme) => {
				document.documentElement.dataset.theme = theme;
			}, id);
			await page.evaluate(() => document.fonts.ready);
			await check(id);
		}
	}

	/** Whether the text of an element is all in one line. */
	const linesOf = (text: Locator) =>
		text.evaluate((node) => {
			const range = document.createRange();
			range.selectNodeContents(node);
			return new Set([...range.getClientRects()].map((box) => Math.round(box.top)))
				.size;
		});

	/** How wide the text of an element is as drawn, whatever its box. */
	const textWidthOf = (text: Locator) =>
		text.evaluate((node) => {
			const range = document.createRange();
			range.selectNodeContents(node.firstChild ?? node);
			return range.getBoundingClientRect().width;
		});

	test("an amount of thousands, how late it is and the button fit one line, in every theme @phone-only", async ({
		page,
	}) => {
		for (const width of widths) {
			await page.setViewportSize({ width, height: 844 });
			await openScreen(page, HOMONYMS, "Início");
			const row = rowsOf(page, CHARGES).first();
			await inEachTheme(page, async (theme) => {
				const at = `${theme} at ${width}`;
				const amount = row.getByText(brl(LATE_CHARGE.amount), { exact: true });
				const [text, button] = [
					await amount.boundingBox(),
					await row.getByRole("button", { name: /^Recebi/ }).boundingBox(),
				];
				if (!text || !button) throw new Error("The amount and the button must show.");
				const middle = (box: { y: number; height: number }) => box.y + box.height / 2;
				expect(Math.abs(middle(text) - middle(button)), at).toBeLessThanOrEqual(1);
				expect(button.height, at).toBeGreaterThanOrEqual(44);
				expect(await linesOf(row.getByText("Atrasada há 64 dias")), at).toBe(1);
				const name = row.getByText(PAYER, { exact: true });
				expect((await name.boundingBox())?.width ?? 0, at).toBeGreaterThan(120);
			});
		}
	});

	test("two rows of the same name say whose they are, and the others say nothing more @phone", async ({
		page,
	}) => {
		await openScreen(page, HOMONYMS, "Início");
		for (const title of [UPCOMING, CHARGES]) {
			const rows = rowsOf(page, title);
			for (const { name, hint } of TWINS) {
				const row = rows.filter({ has: page.getByText(name, { exact: true }) });
				await expect(row.getByText(hint, { exact: true })).toBeVisible();
			}
			await expect(rows.filter({ hasText: /Resp\.|Nasc\./ })).toHaveCount(TWINS.length);
		}
		await expect(
			page.getByRole("button", {
				name: `Receber ${brl(TWIN_CHARGE)} de ${TWINS[0].name} (${TWINS[0].hint})`,
			}),
		).toBeVisible();
	});

	test("the hint of a homonym is whole beside its status on a phone @phone-only", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 360, height: 844 });
		await openScreen(page, HOMONYMS, "Início");
		const hint = rowsOf(page, UPCOMING).getByText(TWINS[0].hint, { exact: true });
		await inEachTheme(page, async (theme) => {
			const isCut = await hint.evaluate((node) => node.scrollWidth > node.clientWidth);
			expect(isCut, theme).toBe(false);
		});
	});

	test("at 320 px the rows of homonyms say the day and what for, and widen nothing @phone-only", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 320, height: 640 });
		await openScreen(page, HOMONYMS, "Início");
		const rows = rowsOf(page, UPCOMING);
		await expect(rows.nth(1)).toContainText(LONG_PARTNER);
		const lines = [
			rows.first().getByText("Amanhã · Retorno", { exact: true }),
			rows.nth(1).getByText("Quarta-feira · Limpeza", { exact: true }),
		];
		await inEachTheme(page, async (theme) => {
			for (const line of lines) {
				const [content, box] = await line.evaluate((node) => [
					node.scrollWidth,
					node.clientWidth,
				]);
				expect(box, theme).toBeGreaterThan(0);
				expect(content, theme).toBeLessThanOrEqual(box ?? 0);
			}
			// Against the width asked for: the emulated phone widens its own window.
			const page320 = await page.evaluate(() => document.documentElement.scrollWidth);
			expect(page320, theme).toBeLessThanOrEqual(320);
		});
	});

	test("the rows of homonyms keep the height of the others side by side", async ({
		page,
	}) => {
		await openScreen(page, HOMONYMS, "Início");
		await inEachTheme(page, async (theme) => {
			const heights = await rowsOf(page, CHARGES).evaluateAll((rows) =>
				rows.map((row) => row.getBoundingClientRect().height),
			);
			expect(new Set(heights).size, theme).toBe(1);
		});
	});

	test("the four labels are one line each, level in their row, and so are the figures @phone-only", async ({
		page,
	}) => {
		for (const width of [360, 390, 768, 1280]) {
			await page.setViewportSize({ width, height: 844 });
			await openScreen(page, HOMONYMS, "Início");
			const figures = sectionOf(page, "Indicadores");
			await inEachTheme(page, async (theme) => {
				const at = `${theme} at ${width}`;
				const labels = await figures.getByRole("link").all();
				expect(labels).toHaveLength(4);
				const tops: number[][] = [];
				for (const label of labels) {
					const box = await label.boundingBox();
					// The text line is at most 17.5 px: two of them would be 35.
					expect(box?.height, at).toBeLessThan(20);
					const figure = await label
						.locator("xpath=../following-sibling::dd[1]")
						.boundingBox();
					tops.push([Math.round(box?.y ?? 0), Math.round(figure?.y ?? 0)]);
				}
				// Written whole, not only for screen readers.
				const charges = figures.getByRole("link", { name: CHARGES, exact: true });
				expect(await textWidthOf(charges), at).toBeGreaterThan(100);
				const perRow = width < 768 ? 2 : 4;
				for (let at0 = 0; at0 < 4; at0 += perRow) {
					const row = tops.slice(at0, at0 + perRow).map(String);
					expect(new Set(row).size, `${at}: ${row.join(" / ")}`).toBe(1);
				}
			});
		}
	});
});

test("a clinic without data starts from zero and says where to begin @phone", async ({
	page,
}) => {
	const { slug } = brandClinic(DEFAULT_THEME);
	await openScreen(page, `/${slug}`, "Início");
	await expect(figureOf(page, "Lucro líquido")).toHaveText(brl(0));
	await expect(figureOf(page, UPCOMING)).toHaveText("0");
	await expect(figureOf(page, CHARGES)).toHaveText(brl(0));
	await expect(rowsOf(page, UPCOMING)).toHaveCount(0);
	await openScreen(page, `/${slug}/atendimentos/proximos`, UPCOMING);
	await expect(
		page.getByText(`Nada previsto para os próximos ${FOLLOW_UP_ALERT_DAYS} dias.`),
	).toBeVisible();
	await openScreen(page, `/${slug}/atendimentos/em-aberto`, "Em aberto");
	await expect(page.getByText("Nenhum atendimento em aberto.")).toBeVisible();

	await openScreen(page, `/${slug}`, "Início");
	await sectionOf(page, "Comece por aqui")
		.getByRole("link", { name: "Registrar atendimento" })
		.click();
	await expect(page.getByRole("heading", { name: "Novo atendimento" })).toBeVisible();
});

test.describe("receiving from the home", () => {
	test("'Receber' records an appointment's balance and the row leaves", async ({
		page,
	}, testInfo) => {
		const { slug } = WORKSHOPS.homeReceipts;
		const patient = uniqueName(testInfo, "Paciente Cobrança");
		await createAppointment(page, slug, patient, { amount: "400" });
		await openReady(page, `/${slug}`, "Início");
		const row = rowsOf(page, CHARGES).filter({ hasText: patient });
		await expect(row).toContainText("Para hoje");
		// This clinic has appointments but nobody planned.
		await expect(sectionOf(page, UPCOMING)).toContainText(
			`Nada previsto para os próximos ${FOLLOW_UP_ALERT_DAYS} dias.`,
		);
		await row.getByRole("button", { name: /^Receber/ }).click();
		const dialog = receiptDialog(page);
		await expect(dialog.getByLabel("Valor", { exact: true })).toHaveValue("400,00");
		await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
		await expect(page.getByText("Recebimento registrado.")).toBeVisible();
		await expect(row).toHaveCount(0);
		await expect(page.getByRole("heading", { name: "Início" })).toBeVisible();
	});

	test("the month being compared stays, read again, after a receipt", async ({
		page,
	}, testInfo) => {
		const { slug } = WORKSHOPS.homeReceipts;
		const payer = uniqueName(testInfo, "Pagador Mês");
		await registerRevenue(page, slug, payer, { amount: "250", expected: "2027-03-14" });
		await openReady(page, `/${slug}`, "Início");
		await page.getByRole("button", { name: "Mês anterior" }).click();
		await expect(contextOf(page, "Lucro líquido")).toHaveText("em fevereiro");
		const before = await figureOf(page, "Lucro líquido").innerText();
		const row = rowsOf(page, CHARGES).filter({ hasText: payer });
		await row.getByRole("button", { name: /^Recebi/ }).click();
		const dialog = page.getByRole("dialog", { name: `Recebido de ${payer}` });
		await dialog.getByLabel("Recebido em").fill("2027-02-20");
		await dialog.getByRole("button", { name: "Registrar recebimento" }).click();
		await expect(dialog).toBeHidden();
		await expect(contextOf(page, "Lucro líquido")).toHaveText("em fevereiro");
		await expect(figureOf(page, "Lucro líquido")).not.toHaveText(before);
	});

	test("'Recebi' on all a clinic has leaves its lists, not the first steps", async ({
		page,
	}, testInfo) => {
		const { slug } = WORKSHOPS.homeRevenue;
		const payer = uniqueName(testInfo, "Pagador Cobrança");
		await registerRevenue(page, slug, payer, {
			amount: "250",
			expected: "2027-03-14",
		});
		await openReady(page, `/${slug}`, "Início");
		const row = rowsOf(page, CHARGES).filter({ hasText: payer });
		await expect(row).toContainText("Atrasada há 1 dia");
		await row.getByRole("button", { name: /^Recebi/ }).click();
		const dialog = page.getByRole("dialog", { name: `Recebido de ${payer}` });
		await dialog.getByRole("button", { name: "Registrar recebimento" }).click();
		await expect(dialog).toBeHidden();
		await expect(row).toHaveCount(0);
		await expect(sectionOf(page, CHARGES)).toBeVisible();
		await expect(page.getByText("Comece por aqui")).toHaveCount(0);
	});

	for (const [screen, path, list] of [
		["the home", "", CHARGES],
		["'Em aberto'", "/atendimentos/em-aberto", "Outras receitas a receber"],
	] as const) {
		test(`on ${screen}, the page stays where it was when the row leaves @phone-only`, async ({
			page,
		}, testInfo) => {
			const { slug } = WORKSHOPS.homeReceipts;
			const payer = uniqueName(testInfo, "Pagador Rolagem");
			await registerRevenue(page, slug, payer, {
				amount: "250",
				expected: "2027-03-01",
			});
			await page.setViewportSize({ width: 390, height: 420 });
			await openReady(page, `/${slug}${path}`, path ? "Em aberto" : "Início");
			const row = rowsOf(page, list).filter({ hasText: payer });
			const receive = row.getByRole("button", { name: /^Recebi/ });
			await receive.evaluate((button) => button.scrollIntoView({ block: "center" }));
			const before = await page.evaluate(() => window.scrollY);
			expect(before).toBeGreaterThan(0);
			await receive.click();
			const dialog = page.getByRole("dialog", { name: `Recebido de ${payer}` });
			await dialog.getByRole("button", { name: "Registrar recebimento" }).click();
			await expect(dialog).toBeHidden();
			await expect(row).toHaveCount(0);
			// On the title of the list, or of the page when the list is gone.
			await expect(page.getByRole("main").locator("h1:focus, h2:focus")).toHaveCount(1);
			const { now, end } = await page.evaluate(() => ({
				now: window.scrollY,
				end: document.documentElement.scrollHeight - window.innerHeight,
			}));
			// A page made shorter may end before that point.
			expect(Math.abs(now - Math.min(before, end))).toBeLessThanOrEqual(1);
		});
	}
});
