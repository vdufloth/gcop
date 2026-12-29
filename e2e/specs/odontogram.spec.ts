import type { Locator, Page, TestInfo } from "@playwright/test";
import { createAppointment } from "../support/appointment-screens.ts";
import { axeViolations } from "../support/axe.ts";
import { expect, test } from "../support/fixtures.ts";
import { openPatientTab } from "../support/health-form-screen.ts";
import { registerPatient } from "../support/patient-screen.ts";
import { expectRefused, uniqueName } from "../support/screen.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * The odontogram: filling the mouth, marking teeth and what it leaves on the
 * patient's history. Each test registers its own patient in
 * "oficina-pacientes". "Today" is 15/03/2027.
 */

const WORKSHOP = WORKSHOPS.patients.slug;

const ownName = (testInfo: TestInfo) => uniqueName(testInfo, "Paciente Sorriso");
const mouth = (page: Page) =>
	page.getByRole("group", { name: "Boca do paciente, vista de frente" });
const tooth = (page: Page, number: number) =>
	mouth(page).getByRole("button", { name: new RegExp(`^Dente ${number}\\b`) });
const panel = (page: Page, number: number) =>
	page.getByRole("region", { name: `Dente ${number}` });
const choice = (page: Page, legend: string, name: string) =>
	page.getByRole("group", { name: legend }).getByRole("button", { name, exact: true });

async function boxOf(target: Locator) {
	const box = await target.boundingBox();
	if (!box) throw new Error("not on the screen");
	return box;
}

async function openOdontogram(page: Page, testInfo: TestInfo, birthDate?: string) {
	await registerPatient(page, WORKSHOP, { name: ownName(testInfo), birthDate });
	await openPatientTab(page, "Odontograma");
}

async function fill(page: Page, name: string): Promise<void> {
	// Once filled, a phone folds the shortcuts away.
	const fold = page.getByRole("button", { name: "Preencher a boca toda" });
	if (
		(await fold.isVisible()) &&
		(await fold.getAttribute("aria-expanded")) === "false"
	) {
		await fold.click();
	}
	await page.getByRole("button", { name, exact: true }).click();
	await expect(page.getByText("Boca preenchida.").first()).toBeVisible();
}

test("a mouth not filled says so, and starts from the usual of the age @phone", async ({
	page,
}, testInfo) => {
	await openOdontogram(page, testInfo, "2021-01-10");
	await expect(page.getByText("Odontograma ainda não preenchido.")).toBeVisible();
	await expect(mouth(page)).toHaveCount(0);
	await fill(page, "Comum com 6 anos");
	// Six years: the first molars and the lower central incisors.
	await expect(tooth(page, 16)).toHaveAccessibleName("Dente 16");
	await expect(tooth(page, 31)).toHaveAccessibleName("Dente 31");
	await expect(tooth(page, 71)).toHaveCount(0);
	await expect(tooth(page, 55)).toHaveAccessibleName("Dente 55");
	await expect(tooth(page, 17)).toHaveAccessibleName("Dente 17, ainda não nasceu");
	expect(await axeViolations(page)).toEqual([]);
	await page.getByRole("button", { name: "Desfazer" }).click();
	await expect(page.getByText("Odontograma ainda não preenchido.")).toBeVisible();
	await expect(page.locator(":focus")).toHaveText("Desfazer");
});

test("a baby's teeth are still to come, and what was told by hand stays @phone", async ({
	page,
}, testInfo) => {
	await openOdontogram(page, testInfo, "2026-03-10");
	await fill(page, "Comum com 12 meses");
	await expect(tooth(page, 71)).toHaveAccessibleName("Dente 71");
	await expect(tooth(page, 55)).toHaveAccessibleName("Dente 55, ainda não nasceu");
	await tooth(page, 55).click();
	await expect(
		choice(page, "Nesta posição, hoje", "O 55 ainda não nasceu"),
	).toHaveAttribute("aria-pressed", "true");
	await choice(page, "Nesta posição, hoje", "Só o 55 (leite)").click();
	await expect(tooth(page, 55)).toHaveAccessibleName("Dente 55");
	// Filled again: the tooth told by hand does not go back.
	await fill(page, "Comum com 12 meses");
	await expect(tooth(page, 55)).toHaveAccessibleName("Dente 55");
});

test("a molar told as missing says so, and filling the mouth keeps it", async ({
	page,
}, testInfo) => {
	await openOdontogram(page, testInfo);
	await fill(page, "Toda permanente");
	await tooth(page, 46).click();
	await choice(page, "Condição", "Ausente ou esfoliado (A)").click();
	// A date the server would refuse is pointed out in its field.
	const day = page.getByLabel("Data", { exact: true });
	const today = await day.inputValue();
	await day.fill("2030-01-01");
	await page.getByRole("button", { name: "Registrar marcação" }).click();
	await expectRefused(day, "Use uma data até 15/03/2027.");
	await day.fill(today);
	await page.getByRole("button", { name: "Registrar marcação" }).click();
	await expect(tooth(page, 46)).toHaveAccessibleName("Dente 46, ausente");
	await expect(choice(page, "Nesta posição, hoje", "Ausente")).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	await fill(page, "Toda permanente");
	await expect(tooth(page, 46)).toHaveAccessibleName("Dente 46, ausente");
});

test("the deciduous and the permanent tooth share a place, each with its marks @phone", async ({
	page,
}, testInfo) => {
	await openOdontogram(page, testInfo);
	await fill(page, "Só de leite");
	await tooth(page, 81).click();
	await choice(page, "Nesta posição, hoje", "81 e 41 juntos").click();
	await expect(tooth(page, 41)).toBeVisible();
	await tooth(page, 41).click();
	await expect(panel(page, 41)).toContainText("Incisivo central inferior direito");
	await choice(page, "Condição", "Selante (S)").click();
	await choice(page, "Tipo", "Planejado").click();
	await page.getByRole("button", { name: "Registrar marcação" }).click();
	await expect(tooth(page, 41)).toHaveAccessibleName("Dente 41, selante (planejado)");
	await expect(tooth(page, 81)).toHaveAccessibleName("Dente 81");
	// The deciduous one falls; the permanent stays with what was marked on it.
	await choice(page, "Nesta posição, hoje", "Só o 41 (permanente)").click();
	await expect(tooth(page, 81)).toHaveCount(0);
	await expect(tooth(page, 41)).toHaveAccessibleName("Dente 41, selante (planejado)");
});

test("marks surfaces, voids a mistake and shows on the history", async ({
	page,
}, testInfo) => {
	await openOdontogram(page, testInfo);
	await fill(page, "Só de leite");
	await tooth(page, 75).click();
	const seventyFive = panel(page, 75);
	await choice(page, "Onde", "Mesial").click();
	await page.getByRole("button", { name: "Registrar marcação" }).click();
	await expect(seventyFive).toContainText("Cárie (oclusal, mesial)");
	await expect(seventyFive).toContainText("Encontrado em 15/03/2027 por");
	await choice(page, "Condição", "Coroa (CO)").click();
	await page.getByRole("button", { name: "Registrar marcação" }).click();
	await expect(tooth(page, 75)).toHaveAccessibleName("Dente 75, coroa");
	await seventyFive.getByRole("button", { name: /^Anular Coroa/ }).click();
	await expect(tooth(page, 75)).toHaveAccessibleName("Dente 75, cárie");
	await expect(seventyFive).toContainText("anulada em 15/03/2027");

	await openPatientTab(page, "Histórico");
	const history = page.getByRole("list", { name: "Histórico" });
	await expect(history).toContainText("Dente 75: cárie, oclusal e mesial (encontrado)");
	await expect(history).not.toContainText("Coroa");
	const filters = page.getByRole("group", { name: "Mostrar no histórico" });
	await filters.getByRole("button", { name: "Dentes" }).click();
	await expect(history.locator(":scope > li")).toHaveCount(1);
});

test("a lost tooth stays dashed until the permanent one is told", async ({
	page,
}, testInfo) => {
	await openOdontogram(page, testInfo);
	await fill(page, "Só de leite");
	await tooth(page, 51).click();
	await choice(page, "Condição", "Ausente ou esfoliado (A)").click();
	await page.getByRole("button", { name: "Registrar marcação" }).click();
	await expect(tooth(page, 51)).toHaveCount(0);
	// The panel follows to the other tooth of the place, and keeps the focus.
	await expect(page.locator(":focus")).toHaveText("Dente 11");
	await expect(page.getByRole("button", { name: "Registrar marcação" })).toHaveCount(0);
	await expect(
		page.getByRole("button", { name: "Marcar o 11 como ausente" }),
	).toBeVisible();
	await expect(tooth(page, 11)).toHaveAccessibleName("Dente 11, ainda não nasceu");
	await tooth(page, 11).click();
	await choice(page, "Nesta posição, hoje", "Só o 11 (permanente)").click();
	await expect(tooth(page, 11)).toHaveAccessibleName("Dente 11");
});

test("is walked with the keyboard", async ({ page }, testInfo) => {
	await openOdontogram(page, testInfo);
	await fill(page, "Toda permanente");
	await tooth(page, 11).focus();
	await page.keyboard.press("ArrowRight");
	await expect(tooth(page, 21)).toBeFocused();
	await expect(panel(page, 21)).toBeVisible();
	await page.keyboard.press("ArrowLeft");
	await page.keyboard.press("ArrowLeft");
	await expect(tooth(page, 12)).toBeFocused();
	await expect(tooth(page, 12)).toHaveAttribute("aria-pressed", "true");
	// "Next" keeps the focus, and the condition chosen goes along.
	await choice(page, "Condição", "Coroa (CO)").click();
	const next = page.getByRole("button", { name: "Próximo dente" });
	await next.click();
	await expect(panel(page, 11)).toBeVisible();
	await expect(next).toBeFocused();
	await expect(choice(page, "Condição", "Coroa (CO)")).toHaveAttribute(
		"aria-pressed",
		"true",
	);
});

test("opens from an appointment, with the date of the visit", async ({
	page,
}, testInfo) => {
	const fields = { date: "2027-03-12", amount: "200" };
	await createAppointment(page, WORKSHOP, ownName(testInfo), fields);
	await page.getByRole("link", { name: "Marcar dentes" }).click();
	await fill(page, "Só de leite");
	await expect(page.getByLabel("Data", { exact: true })).toHaveValue("2027-03-12");
	await page.getByRole("button", { name: "Registrar marcação" }).click();
	await expect(panel(page, 51)).toContainText("Encontrado em 12/03/2027");
});

test("a filling is undone after a reload, but not once a tooth was marked", async ({
	page,
}, testInfo) => {
	await openOdontogram(page, testInfo);
	const undo = page.getByRole("button", { name: "Desfazer" });
	await fill(page, "Só de leite");
	await fill(page, "Toda permanente");
	await page.reload();
	await undo.click();
	await expect(tooth(page, 51)).toBeVisible();
	await expect(tooth(page, 11)).toHaveCount(0);
	await fill(page, "Toda permanente");
	await page.getByRole("button", { name: "Registrar marcação" }).click();
	await expect(tooth(page, 11)).toHaveAccessibleName("Dente 11, cárie");
	await expect(undo).toHaveAttribute("aria-disabled", "true");
	// A second tap does not leave the same mark twice.
	await page.getByRole("button", { name: "Registrar marcação" }).click();
	await expect(
		page.getByText("Esta marcação já está registrada neste dia."),
	).toBeVisible();
	await expect(
		panel(page, 11).getByRole("button", { name: /^Anular Cárie/ }),
	).toHaveCount(1);
});

test("the numbers of teeth side by side behind the deciduous ones answer to their own tap @phone", async ({
	page,
}, testInfo) => {
	await openOdontogram(page, testInfo);
	await fill(page, "Só de leite");
	for (const [before, place] of [
		[52, 12],
		[51, 11],
		[61, 21],
		[62, 22],
	] as const) {
		await tooth(page, before).click();
		await choice(page, "Nesta posição, hoje", `${before} e ${place} juntos`).click();
		await expect(tooth(page, place)).toBeVisible();
	}
	for (const number of [12, 11, 21, 22]) {
		await mouth(page).getByText(String(number), { exact: true }).click();
		await expect(panel(page, number)).toBeVisible();
	}
});

test("the story of a lost deciduous tooth is one tap away", async ({
	page,
}, testInfo) => {
	await openOdontogram(page, testInfo);
	await fill(page, "Só de leite");
	await tooth(page, 75).click();
	await choice(page, "Condição", "Ausente ou esfoliado (A)").click();
	await page.getByRole("button", { name: "Registrar marcação" }).click();
	await page.getByRole("button", { name: "Ver a evolução do 75" }).click();
	await expect(panel(page, 75)).toContainText("Ausente ou esfoliado");
	await expect(page.locator(":focus")).toHaveText("Dente 75");
});

test("a canal is told treated or planned by the legend, and the history has a line per tooth", async ({
	page,
}, testInfo) => {
	await openOdontogram(page, testInfo);
	await fill(page, "Toda permanente");
	const register = async (condition: string, kind: string) => {
		await choice(page, "Condição", condition).click();
		await choice(page, "Tipo", kind).click();
		await page.getByRole("button", { name: "Registrar marcação" }).click();
	};
	await tooth(page, 36).click();
	await register("Tratamento de canal (TC)", "Feito");
	await expect(tooth(page, 36)).toHaveAccessibleName("Dente 36, tratamento de canal");
	await register("Coroa (CO)", "Feito");
	// The crown comes last and covers the tooth: the canal is still told.
	await expect(tooth(page, 36)).toHaveAccessibleName(
		"Dente 36, coroa, tratamento de canal",
	);
	const arches = page.getByRole("region", { name: "Arcadas" });
	await expect(arches.getByRole("listitem")).toHaveText([
		"Canal tratado",
		"Canal planejado",
	]);
	await openPatientTab(page, "Histórico");
	await expect(page.getByRole("list", { name: "Histórico" })).toContainText(
		"Dente 36: tratamento de canal (feito); coroa (feito)",
	);
});

test("a date that is not today is said, and goes back to today in one tap", async ({
	page,
}, testInfo) => {
	await openOdontogram(page, testInfo);
	await fill(page, "Só de leite");
	const other = page.getByText("Data diferente de hoje:");
	await expect(other).toHaveCount(0);
	const day = page.getByLabel("Data", { exact: true });
	await day.fill("2027-03-10");
	await expect(other).toContainText("10/03/2027");
	// It goes on to the next tooth, where it would be forgotten.
	await tooth(page, 75).click();
	await expect(other).toBeVisible();
	// A tooth still to come has no field for the date, and says it all the same.
	await choice(page, "Nesta posição, hoje", "Só o 35 (permanente)").click();
	await tooth(page, 36).click();
	await expect(other).toBeVisible();
	await page.getByRole("button", { name: "Usar hoje" }).click();
	await expect(other).toHaveCount(0);
	await tooth(page, 74).click();
	await expect(day).toHaveValue("2027-03-15");
});

test("on a phone “Registrar marcação” stays in sight, over no field nor the menu @phone-only", async ({
	page,
}, testInfo) => {
	await openOdontogram(page, testInfo);
	await fill(page, "Só de leite");
	const shortcut = page.getByRole("button", { name: "Só de leite", exact: true });
	await expect(shortcut).toBeHidden();
	const register = page.getByRole("button", { name: "Registrar marcação" });
	const menu = page.locator(".app-bottom-bar");
	const isClearOfMenu = async () => {
		const [button, bar] = [await boxOf(register), await boxOf(menu)];
		return button.y + button.height <= bar.y;
	};
	await page
		.getByRole("group", { name: "Condição" })
		.evaluate((group) => group.scrollIntoView({ block: "center" }));
	await expect(register).toBeInViewport({ ratio: 1 });
	expect(await isClearOfMenu()).toBe(true);
	// The date, focused, stops above the bar.
	const day = page.getByLabel("Data", { exact: true });
	await page.evaluate(() => window.scrollTo(0, 0));
	await day.focus();
	await expect(day).toBeInViewport({ ratio: 1 });
	await expect
		.poll(async () => {
			const [date, button] = [await boxOf(day), await boxOf(register)];
			return button.y - (date.y + date.height);
		})
		.toBeGreaterThanOrEqual(0);
	// Cut by the keyboard, there is no room for a fixed bar.
	await page.setViewportSize({ width: 390, height: 420 });
	await expect(page.locator(".mark-bar")).toHaveCSS("position", "static");
});

test("on a phone the bar says everything it records, whole at 320 px @phone-only", async ({
	page,
}, testInfo) => {
	await openOdontogram(page, testInfo);
	await fill(page, "Toda permanente");
	await page.setViewportSize({ width: 320, height: 568 });
	await tooth(page, 14).click();
	const register = page.getByRole("button", { name: "Registrar marcação" });
	const says = async (text: string) => {
		await expect(register).toHaveAccessibleDescription(text);
		const summary = page.locator(".mark-bar p");
		await expect(summary).toBeInViewport({ ratio: 1 });
		const isCut = await summary.evaluate(
			(box) => box.scrollWidth > box.clientWidth || box.scrollHeight > box.clientHeight,
		);
		expect(isCut).toBe(false);
	};
	await page
		.getByRole("group", { name: "Condição" })
		.evaluate((group) => group.scrollIntoView({ block: "center" }));
	// With surfaces and a single kind, which has no choice on the screen.
	await says("Dente 14 · Cárie, oclusal · Encontrado");
	await choice(page, "Condição", "Restauração (R)").click();
	await choice(page, "Onde", "Mesial").click();
	const kinds = page.getByRole("group", { name: "Tipo" });
	await kinds.getByRole("button", { name: "Planejado" }).focus();
	const [last, bar] = [await boxOf(kinds), await boxOf(page.locator(".mark-bar"))];
	expect(last.y + last.height).toBeLessThanOrEqual(bar.y);
	await choice(page, "Tipo", "Planejado").click();
	await says("Dente 14 · Restauração, oclusal e mesial · Planejado");
	for (const face of ["Distal", "Vestibular", "Palatina"]) {
		await choice(page, "Onde", face).click();
	}
	await says("Dente 14 · Restauração, todas as faces · Planejado");
	for (const face of ["Oclusal", "Mesial", "Distal", "Vestibular", "Palatina"]) {
		await choice(page, "Onde", face).click();
	}
	await says("Dente 14 · Restauração, nenhuma face · Planejado");
	// The whole tooth: no surfaces. The kind chosen goes on.
	await choice(page, "Condição", "Coroa (CO)").click();
	await says("Dente 14 · Coroa · Planejado");
	await choice(page, "Condição", "Extração indicada (EI)").click();
	await says("Dente 14 · Extração indicada · Planejado");
	await page.getByLabel("Data", { exact: true }).fill("2027-03-10");
	await says("Dente 14 · Extração indicada · Planejado · 10/03/2027");
	await register.click();
	await expect(tooth(page, 14)).toHaveAccessibleName("Dente 14, extração indicada");
});

for (const size of [
	{ width: 390, height: 800 },
	{ width: 320, height: 568 },
]) {
	test(`the notice of a mark leaves the button free at ${size.width} px @phone-only`, async ({
		page,
	}, testInfo) => {
		await openOdontogram(page, testInfo);
		await fill(page, "Toda permanente");
		await page.setViewportSize(size);
		await tooth(page, 14).click();
		await choice(page, "Condição", "Restauração (R)").click();
		for (const face of ["Mesial", "Distal", "Vestibular"]) {
			await choice(page, "Onde", face).click();
		}
		const register = page.getByRole("button", { name: "Registrar marcação" });
		const notice = page.locator("[data-sonner-toast]");
		await expect(notice).toHaveCount(0);
		await register.click();
		await expect(notice).toBeVisible();
		// At the end of the page the bar is at its highest.
		await page.evaluate(() =>
			window.scrollTo(0, document.documentElement.scrollHeight),
		);
		await expect
			.poll(async () => {
				const [said, bar] = [
					await boxOf(notice),
					await boxOf(page.locator(".mark-bar")),
				];
				return bar.y - (said.y + said.height);
			})
			.toBeGreaterThanOrEqual(0);
	});
}

test("another tooth chosen while a mark is saved keeps the focus", async ({
	page,
}, testInfo) => {
	await openOdontogram(page, testInfo);
	await fill(page, "Toda permanente");
	await tooth(page, 14).click();
	let release = () => {};
	const held = new Promise<void>((resolve) => {
		release = resolve;
	});
	await page.route("**/_serverFn/**", async (route) => {
		if (route.request().method() === "POST") await held;
		await route.continue();
	});
	await page.getByRole("button", { name: "Registrar marcação" }).click();
	await expect(page.getByRole("button", { name: "Registrando…" })).toBeVisible();
	await tooth(page, 16).click();
	await tooth(page, 16).focus();
	release();
	await expect(tooth(page, 14)).toHaveAccessibleName("Dente 14, cárie");
	await expect(page.getByText("Marcação registrada.")).toBeVisible();
	// The focus is settled two frames after the notice.
	await page.evaluate(
		() =>
			new Promise((done) =>
				requestAnimationFrame(() =>
					requestAnimationFrame(() => requestAnimationFrame(done)),
				),
			),
	);
	await expect(tooth(page, 16)).toBeFocused();
});

test("a tooth that is gone has no sign on its panel, as on the chart", async ({
	page,
}, testInfo) => {
	await openOdontogram(page, testInfo);
	await fill(page, "Toda permanente");
	await tooth(page, 46).click();
	const register = page.getByRole("button", { name: "Registrar marcação" });
	const crosses = panel(page, 46).locator(
		'figure path[stroke="var(--mark-extraction)"]',
	);
	const canal = panel(page, 46).locator('figure circle[fill="var(--mark-root-canal)"]');
	await choice(page, "Condição", "Tratamento de canal (TC)").click();
	await register.click();
	await expect(canal).toHaveCount(1);
	await choice(page, "Condição", "Extração indicada (EI)").click();
	await register.click();
	await expect(crosses).toHaveCount(2);
	await choice(page, "Condição", "Ausente ou esfoliado (A)").click();
	await register.click();
	await expect(tooth(page, 46)).toHaveAccessibleName(/^Dente 46, ausente/);
	await expect(crosses).toHaveCount(0);
	await expect(canal).toHaveCount(0);
});
