import type { Locator, Page } from "@playwright/test";
import {
	daysFromToday,
	type FollowUpGroup,
	followUpGroups,
} from "../model/calculator.ts";
import {
	APPOINTMENTS,
	CLINIC,
	FOLLOW_UP_ALERT_DAYS,
	type ModelFollowUp,
	type ModelPatient,
	PATIENTS,
} from "../model/dataset.ts";
import { brDate } from "../model/money.ts";
import { expect, test } from "../support/fixtures.ts";
import {
	FOLLOW_UP_TABS,
	followUpDialog,
	followUpRows,
	openDueLine,
	openFollowUps,
	STATUS_LABELS,
	showTab,
	tabOf,
} from "../support/follow-up-screen.ts";
import { openScreen } from "../support/screen.ts";

/*
 * The follow-up board of "exemplo", read only: tabs, counts, order and what
 * each row says, against the groups the calculator derives from the dataset.
 */

const SLUG = CLINIC.slug;
const GROUPS = followUpGroups();
const GROUP_KEYS = Object.keys(FOLLOW_UP_TABS) as FollowUpGroup[];
/** Tabs listed by due date; the other two are only checked as a set. */
const ORDERED_BY_DUE: FollowUpGroup[] = ["overdue", "upcoming", "later"];

function patientOf(followUp: ModelFollowUp): ModelPatient {
	const patient = PATIENTS.find((each) => each.key === followUp.patient);
	if (!patient) throw new Error(`Unknown patient "${followUp.patient}" in FOLLOW_UPS.`);
	return patient;
}

/** The second line that tells homonyms apart: guardian, else birth date. */
function hintOf(patient: ModelPatient): string | null {
	if (patient.guardianName) return `Resp. ${patient.guardianName}`;
	return patient.birthDate ? `Nasc. ${brDate(patient.birthDate)}` : null;
}

function dueLineOf(followUp: ModelFollowUp): string {
	const done = followUp.status === "attended" || followUp.status === "dropped";
	if (done) return `Previsto para ${brDate(followUp.dueDate ?? "")}`;
	const days = followUp.dueDate === null ? 0 : daysFromToday(followUp.dueDate);
	return openDueLine(followUp.dueDate, days);
}

function byDueDate(followUps: ModelFollowUp[]): ModelFollowUp[] {
	return [...followUps].sort((a, b) =>
		(a.dueDate ?? "").localeCompare(b.dueDate ?? ""),
	);
}

/** A mobile number (11 digits, 9 after the area code) has WhatsApp; a landline has not. */
function whatsAppOf(patient: ModelPatient): string | null {
	const phone = patient.guardianPhone ?? "";
	return phone.length === 11 && phone[2] === "9" ? `https://wa.me/55${phone}` : null;
}

/** The row of a seeded follow-up in the tab on screen, found by patient and due line. */
function rowOf(page: Page, followUp: ModelFollowUp): Locator {
	const patient = patientOf(followUp);
	return followUpRows(page)
		.filter({ has: page.getByRole("link", { name: patient.name, exact: true }) })
		.filter({ hasText: hintOf(patient) ?? patient.name })
		.filter({ hasText: dueLineOf(followUp) })
		.filter({ hasText: followUp.notes ?? "" });
}

async function expectRow(page: Page, followUp: ModelFollowUp): Promise<void> {
	const patient = patientOf(followUp);
	const row = rowOf(page, followUp);
	await expect(row).toHaveCount(1);
	await expect(
		row.getByText(STATUS_LABELS[followUp.status], { exact: true }).first(),
	).toBeVisible();
	await expect(row.getByText("Inativo", { exact: true })).toHaveCount(
		patient.active ? 0 : 1,
	);
}

test("each tab carries the count of its group @phone", async ({ page }) => {
	await openFollowUps(page, SLUG);
	for (const group of GROUP_KEYS) {
		const label = FOLLOW_UP_TABS[group];
		await expect(tabOf(page, label)).toHaveText(
			new RegExp(`^${label}\\s*${GROUPS[group].length}$`),
		);
	}
	// The dataset has every group and status, so no count is trivially zero.
	expect(GROUP_KEYS.map((group) => GROUPS[group].length)).toEqual([3, 3, 2, 2, 2]);
});

for (const group of GROUP_KEYS) {
	test(`the tab “${FOLLOW_UP_TABS[group]}” lists its follow-ups with due text and status @phone`, async ({
		page,
	}) => {
		await openFollowUps(page, SLUG);
		await showTab(page, FOLLOW_UP_TABS[group]);
		await expect(followUpRows(page)).toHaveCount(GROUPS[group].length);
		for (const followUp of GROUPS[group]) await expectRow(page, followUp);
		if (!ORDERED_BY_DUE.includes(group)) return;
		const lines = byDueDate(GROUPS[group]).map(
			(followUp) => new RegExp(dueLineOf(followUp)),
		);
		await expect(followUpRows(page)).toContainText(lines);
	});
}

test("the due text covers overdue, today and the edges of the alert window", async ({
	page,
}) => {
	await openFollowUps(page, SLUG);
	await expect(followUpRows(page).first()).toContainText(
		"Previsto para 20/02/2027 · atrasado há 23 dias",
	);
	await showTab(page, "Próximos");
	await expect(followUpRows(page).first()).toContainText(
		"Previsto para 15/03/2027 · hoje",
	);
	await expect(followUpRows(page).last()).toContainText(
		`· em ${FOLLOW_UP_ALERT_DAYS} dias`,
	);
	await expect(
		page.getByText(`previstos de hoje até daqui a ${FOLLOW_UP_ALERT_DAYS} dias`),
	).toBeVisible();
	await showTab(page, "Mais adiante");
	await expect(followUpRows(page).first()).toContainText(
		`· em ${FOLLOW_UP_ALERT_DAYS + 1} dias`,
	);
	await showTab(page, "Sem data");
	await expect(followUpRows(page).first()).toContainText("Sem data prevista");
});

test("the tab comes from the address and an unknown one falls back to the first", async ({
	page,
}) => {
	await openScreen(page, `/${SLUG}/retornos?tab=mais-adiante`, "Retornos");
	await expect(tabOf(page, "Mais adiante")).toHaveAttribute("aria-selected", "true");
	await openScreen(page, `/${SLUG}/retornos?tab=nenhuma`, "Retornos");
	await expect(tabOf(page, "Atrasados")).toHaveAttribute("aria-selected", "true");
});

test("homonyms are told apart on the row and in the names of its buttons", async ({
	page,
}) => {
	await openFollowUps(page, SLUG);
	const rows = followUpRows(page).filter({
		has: page.getByRole("link", { name: "Paciente Teste", exact: true }),
	});
	await expect(rows).toHaveCount(2);
	await expect(rows.filter({ hasText: "Resp. Responsável Um" })).toHaveCount(1);
	await expect(rows.filter({ hasText: "Nasc. 17/05/2020" })).toHaveCount(1);
	for (const hint of ["Resp. Responsável Um", "Nasc. 17/05/2020"]) {
		const label = `retorno de Paciente Teste (${hint})`;
		await expect(page.getByRole("button", { name: `Editar ${label}` })).toHaveCount(1);
		await expect(page.getByRole("button", { name: `Excluir ${label}` })).toHaveCount(1);
	}
});

test("a follow-up planned from an appointment links to it", async ({ page }) => {
	const origin = APPOINTMENTS.find((appointment) => appointment.key === "twoMonths");
	await openFollowUps(page, SLUG);
	await showTab(page, "Concluídos");
	const row = followUpRows(page).filter({ hasText: "Compareceu" });
	const link = row.getByRole("link", {
		name: `Atendimento de ${brDate(origin?.date ?? "")}`,
	});
	await expect(link).toHaveAttribute(
		"href",
		new RegExp(`^/${SLUG}/atendimentos/[0-9a-f-]+$`),
	);
	await expect(row).toContainText(`· ${origin?.procedure}`);
	// Closed follow-ups keep the date and lose the day count and the one-tap buttons.
	await expect(row).not.toContainText("atrasado");
	await expect(row.getByRole("button", { name: "Desistiu" })).toHaveCount(0);
});

test("WhatsApp shows only for a mobile number, with nothing about the patient in the link", async ({
	page,
}) => {
	await openFollowUps(page, SLUG);
	for (const group of GROUP_KEYS) {
		await showTab(page, FOLLOW_UP_TABS[group]);
		for (const followUp of GROUPS[group]) {
			const expected = whatsAppOf(patientOf(followUp));
			const link = rowOf(page, followUp).getByRole("link", { name: "WhatsApp" });
			await expect(link).toHaveCount(expected ? 1 : 0);
			// Exactly the number: no text, no name, no query string.
			if (expected) await expect(link).toHaveAttribute("href", expected);
		}
	}
	// The dataset has a mobile, a landline and patients without phone.
	const links = GROUP_KEYS.flatMap((group) => GROUPS[group]).map((each) =>
		whatsAppOf(patientOf(each)),
	);
	expect(new Set(links)).toEqual(new Set(["https://wa.me/5511987654321", null]));
	expect(PATIENTS.some((patient) => patient.guardianPhone === "1133334444")).toBe(true);
});

test("the home lists the overdue and the upcoming follow-ups with their counts @phone", async ({
	page,
}) => {
	await openScreen(page, `/${SLUG}`, "Retornos atrasados");
	await expect(page.getByRole("heading", { name: "Próximos retornos" })).toBeVisible();
	const rows = page.getByRole("listitem");
	await expect(rows.filter({ hasText: /· atrasado há \d+ dias?/ })).toHaveCount(
		GROUPS.overdue.length,
	);
	await expect(rows.filter({ hasText: /· (hoje|amanhã|em \d+ dias)/ })).toHaveCount(
		GROUPS.upcoming.length,
	);
	// Most overdue first; the actions stay on the follow-up screen.
	// Short: the date and how late, without "Previsto para", whole even at 360 px.
	const mostOverdue = rows.filter({ hasText: "· atrasado há" }).first();
	await expect(mostOverdue).toContainText("20/02/2027 · atrasado há 23 dias");
	await expect(mostOverdue).not.toContainText("Previsto para");
	await page.setViewportSize({ width: 360, height: 640 });
	const lateness = mostOverdue.getByText("20/02/2027 · atrasado há 23 dias");
	await expect(lateness).toBeVisible();
	// Nothing cut off: the line holds all of its text.
	expect(await lateness.evaluate((line) => line.scrollWidth <= line.clientWidth)).toBe(
		true,
	);
	await expect(page.getByRole("button", { name: "Compareceu" })).toHaveCount(0);
	// Two lines each: the appointment it came from and the notes stay on Retornos.
	await expect(page.getByRole("link", { name: /^Atendimento de / })).toHaveCount(0);
	await expect(page.getByRole("link", { name: /^WhatsApp/ }).first()).toHaveAttribute(
		"href",
		"https://wa.me/5511987654321",
	);
	await expect(
		page.getByRole("link", { name: `Ver os ${GROUPS.overdue.length} atrasados` }),
	).toBeVisible();
	await page
		.getByRole("link", { name: `Ver os ${GROUPS.upcoming.length} próximos` })
		.click();
	await expect(tabOf(page, "Próximos")).toHaveAttribute("aria-selected", "true");
});

test("the patient picker of a new follow-up ignores accents and leaves inactive patients out", async ({
	page,
}) => {
	await openFollowUps(page, SLUG);
	await page.getByRole("button", { name: "Novo retorno" }).click();
	const dialog = followUpDialog(page);
	const search = dialog.getByLabel("Paciente");
	await search.fill("agata");
	await expect(dialog.getByRole("option", { name: "Ágata Exemplo" })).toBeVisible();
	await search.fill("paciente teste");
	await expect(
		dialog.getByRole("option", { name: "Paciente Teste Resp. Responsável Um" }),
	).toBeVisible();
	await expect(
		dialog.getByRole("option", { name: "Paciente Teste Nasc. 17/05/2020" }),
	).toBeVisible();
	await search.fill("inativo");
	await expect(dialog.getByText("Nenhum paciente encontrado.")).toBeVisible();
	await dialog.getByRole("button", { name: "Cancelar" }).click();
	await expect(dialog).toBeHidden();
});
