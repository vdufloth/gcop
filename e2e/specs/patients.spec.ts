import type { Page, TestInfo } from "@playwright/test";
import {
	ageText,
	daysFromToday,
	patientVisits,
	settlementOf,
} from "../model/calculator.ts";
import {
	CLINIC,
	ENTRIES,
	FOLLOW_UP_ALERT_DAYS,
	FOLLOW_UPS,
	PATIENTS,
} from "../model/dataset.ts";
import { brDate, brl } from "../model/money.ts";
import { expect, test } from "../support/fixtures.ts";
import {
	dueWords,
	followUpDialog,
	planFollowUp,
	STATUS_LABELS,
} from "../support/follow-up-screen.ts";
import {
	fillPatient,
	openPatients,
	patientDialog,
	patientLinks,
	patientRows,
	registerPatient,
	searchPatients,
	startPatient,
} from "../support/patient-screen.ts";
import {
	GUARDED_PATIENT,
	PAGED_PATIENT_PREFIX,
	PAGED_PATIENTS,
	WIDE_PATIENT,
} from "../support/patient-workshop-data.ts";
import {
	expectTableFits,
	figureOf,
	loosely,
	recordRows,
	showMore,
	uniqueName,
} from "../support/screen.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * Patients: the list and its search, the registration dialog and the ficha.
 * Tests that write work in "oficina-pacientes", each on a patient of its own;
 * tests that only read use the seeded patients of "exemplo".
 */

const WORKSHOP = WORKSHOPS.patients.slug;
const EXAMPLE = CLINIC.slug;
const CONFLICT =
	"Este registro foi alterado em outra tela. Recarregue para ver a versão atual.";
/** The next follow-up as the list words it: the date, and how far when overdue or near. */
function nextDueText(dueDate: string): string {
	const days = daysFromToday(dueDate);
	const near = days < 0 || days <= FOLLOW_UP_ALERT_DAYS;
	return near ? `${brDate(dueDate)} · ${dueWords(days)}` : brDate(dueDate);
}

const NOT_DELETABLE =
	"Com lançamentos ou retornos, o paciente não pode ser excluído, só desativado.";

function ownName(testInfo: TestInfo): string {
	return uniqueName(testInfo, "Paciente Novo");
}

/** Opens the ficha of the seeded "Paciente Teste" whose guardian is "Responsável Um". */
async function openSeededFicha(page: Page): Promise<void> {
	await openPatients(page, EXAMPLE);
	await patientRows(page, "Responsável Um")
		.getByRole("link", { name: /^Paciente Teste/ })
		.click();
	await expect(figureOf(page, "Responsável")).toHaveText("Responsável Um");
}

test.describe("list and search", () => {
	test("registers a patient and opens the ficha from the toast @phone", async ({
		page,
	}, testInfo) => {
		const name = ownName(testInfo);
		await openPatients(page, WORKSHOP);
		const dialog = await startPatient(page, {
			name,
			birthDate: "2020-05-17",
			guardianName: "Responsável Novo",
			guardianPhone: "(11) 98765-4321",
			notes: "Prefere atendimento pela manhã.",
		});
		await dialog.getByRole("button", { name: "Cadastrar" }).click();
		await expect(page.getByText("Paciente cadastrado.")).toBeVisible();
		// It stays on the list: the next patient is usually registered right after.
		await expect(page.getByRole("heading", { name: "Pacientes" })).toBeVisible();
		await page.getByRole("button", { name: "Abrir ficha" }).click();
		await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
		await expect(figureOf(page, "Data de nascimento")).toHaveText("17/05/2020");
		await expect(figureOf(page, "Responsável")).toHaveText("Responsável Novo");
		await expect(figureOf(page, "WhatsApp do responsável")).toHaveText(
			"(11) 98765-4321",
		);
		await expect(figureOf(page, "Observações")).toHaveText(
			"Prefere atendimento pela manhã.",
		);
		await expect(page).toHaveTitle(`Paciente · ${WORKSHOPS.patients.name} · GCOP`);
	});

	test("requires only the name and refuses an invalid WhatsApp", async ({
		page,
	}, testInfo) => {
		await openPatients(page, WORKSHOP);
		const dialog = await startPatient(page, {
			name: ownName(testInfo),
			guardianPhone: "123",
		});
		await dialog.getByRole("button", { name: "Cadastrar" }).click();
		await expect(dialog.getByRole("alert")).toHaveText(
			"WhatsApp inválido: informe o DDD e o número.",
		);
		await fillPatient(dialog, { guardianPhone: "" });
		await dialog.getByRole("button", { name: "Cadastrar" }).click();
		await expect(page.getByText("Paciente cadastrado.")).toBeVisible();
	});

	test("search ignores accents and case, by POST, and keeps the name out of the address", async ({
		page,
	}) => {
		await openPatients(page, EXAMPLE);
		for (const query of ["agata", "ÁGATA EX", "gatá"]) {
			const searched = page.waitForRequest((request) =>
				request.url().includes("/_serverFn/"),
			);
			await searchPatients(page, query);
			const request = await searched;
			expect(request.method()).toBe("POST");
			expect(decodeURIComponent(request.url()).toLowerCase()).not.toContain("gat");
			await expect(patientLinks(page, "Ágata Exemplo")).toHaveCount(1);
			await expect(patientLinks(page, "Paciente")).toHaveCount(0);
			expect(decodeURIComponent(page.url()).toLowerCase()).not.toContain("gat");
		}
		await searchPatients(page, "nome que ninguém tem");
		await expect(page.getByText("Nenhum paciente encontrado.")).toBeVisible();
	});

	test("lists homonyms as separate patients and shows the guardian", async ({
		page,
	}) => {
		const homonyms = PATIENTS.filter((patient) => patient.name === "Paciente Teste");
		await openPatients(page, EXAMPLE);
		await searchPatients(page, "paciente teste");
		await expect(patientLinks(page, "Paciente Teste")).toHaveCount(homonyms.length);
		await expect(patientRows(page, "Responsável Um")).toContainText("(11) 98765-4321");
		// The homonym without a guardian is told apart by the birth date and age.
		const bornOn = homonyms.find((patient) => patient.birthDate)?.birthDate ?? "";
		expect(bornOn).not.toBe("");
		const born = new RegExp(`${loosely(brDate(bornOn))}\\s*\\(${ageText(bornOn)}\\)`);
		await expect(patientRows(page, born)).toHaveCount(1);
	});

	test("the table shows guardian, WhatsApp, birth date, last visit and next follow-up", async ({
		page,
	}) => {
		const visits = patientVisits("teste1");
		expect(visits.lastAppointment).not.toBeNull();
		expect(visits.nextDue).toBeTruthy();
		await openPatients(page, EXAMPLE);
		await expect(
			page.getByRole("table", { name: "Pacientes" }).getByRole("columnheader"),
		).toHaveText([
			"Nome",
			"Responsável",
			"WhatsApp",
			"Nascimento",
			"Últ. atendimento",
			"Próximo retorno",
		]);
		const due = visits.nextDue ?? "";
		await expect(patientRows(page, "Responsável Um").getByRole("cell")).toHaveText([
			"Paciente Teste",
			"Responsável Um",
			"(11) 98765-4321",
			"—",
			brDate(visits.lastAppointment ?? ""),
			// The date, and how late on a line of its own.
			new RegExp(`^${loosely(brDate(due))}\\s*${dueWords(daysFromToday(due))}$`),
		]);
		// A click anywhere on the row opens the ficha.
		await patientRows(page, "Responsável Um").getByText("(11) 98765-4321").click();
		await expect(figureOf(page, "Responsável")).toHaveText("Responsável Um");
	});

	test("a card shows the guardian and the visits on a phone @phone-only", async ({
		page,
	}) => {
		const visits = patientVisits("teste1");
		await openPatients(page, EXAMPLE);
		await expect(page.getByRole("table")).toHaveCount(0);
		const card = patientRows(page, "Responsável Um");
		await expect(card).toContainText("Responsável Um · (11) 98765-4321");
		await expect(card).toContainText(
			`Último atendimento ${brDate(visits.lastAppointment ?? "")}`,
		);
		await expect(card).toContainText(
			`Próximo retorno ${nextDueText(visits.nextDue ?? "")}`,
		);
	});

	test("the table holds its widest row whole at 768, 1024 and 1280 px", async ({
		page,
	}) => {
		for (const width of [768, 1024, 1280]) {
			await page.setViewportSize({ width, height: 900 });
			await openPatients(page, WORKSHOP);
			const row = patientRows(page, WIDE_PATIENT.guardianName);
			await expect(row).toContainText(`(${ageText(WIDE_PATIENT.birthDate)})`);
			await expect(row).toContainText("atrasado há");
			await expectTableFits(page.getByRole("table", { name: "Pacientes" }));
			await expect(row.getByText(/^atrasado há/)).toBeInViewport({ ratio: 1 });
		}
	});

	test("a page that comes back after a newer search is dropped", async ({ page }) => {
		await openPatients(page, WORKSHOP);
		await expect(recordRows(page)).toHaveCount(50);
		const isPage = (body: string | null) => (body ?? "").includes('"after"');
		// The next page is slow; the search typed meanwhile answers first.
		await page.route("**/_serverFn/**", async (route) => {
			const slow = isPage(route.request().postData());
			await new Promise((done) => setTimeout(done, slow ? 1500 : 200));
			await route.continue();
		});
		const latePage = page.waitForResponse((response) =>
			isPage(response.request().postData()),
		);
		await showMore(page);
		await searchPatients(page, GUARDED_PATIENT.query);
		await expect(recordRows(page)).toHaveCount(1);
		await latePage;
		// Still the newer search's answer, without the old list's pages.
		await expect(patientLinks(page, GUARDED_PATIENT.name)).toHaveCount(1);
		await expect(recordRows(page)).toHaveCount(1);
		await expect(page.getByRole("button", { name: "Mostrar mais" })).toHaveCount(0);

		// And "Mostrar mais" still works for the next search.
		await searchPatients(page, PAGED_PATIENT_PREFIX.toLowerCase());
		await expect(recordRows(page)).toHaveCount(50);
		await showMore(page);
		await expect(recordRows(page)).toHaveCount(PAGED_PATIENTS.length);
	});

	test("finds a child by the guardian's name", async ({ page }) => {
		await openPatients(page, WORKSHOP);
		await searchPatients(page, GUARDED_PATIENT.query);
		await expect(patientLinks(page, GUARDED_PATIENT.name)).toHaveCount(1);
		await expect(recordRows(page)).toHaveCount(1);
		await expect(patientRows(page, GUARDED_PATIENT.name)).toContainText(
			GUARDED_PATIENT.guardianName,
		);
	});

	test("more patients than a page bring the next one from the server @phone", async ({
		page,
	}) => {
		await openPatients(page, WORKSHOP);
		await searchPatients(page, PAGED_PATIENT_PREFIX.toLowerCase());
		await expect(recordRows(page)).toHaveCount(50);
		await expect(page.getByText("Mostrando 50 pacientes; há mais.")).toBeVisible();
		const nextPage = page.waitForRequest((request) =>
			request.url().includes("/_serverFn/"),
		);
		await showMore(page);
		expect((await nextPage).method()).toBe("POST");
		await expect(recordRows(page)).toHaveCount(PAGED_PATIENTS.length);
		await expect(patientLinks(page, PAGED_PATIENTS.at(-1) ?? "")).toHaveCount(1);
		await expect(page.getByRole("button", { name: "Mostrar mais" })).toHaveCount(0);
		expect(decodeURIComponent(page.url()).toLowerCase()).not.toContain("paginado");

		// A new search starts again from its first page.
		await searchPatients(page, `${PAGED_PATIENT_PREFIX} 0`);
		await expect(recordRows(page)).toHaveCount(9);
	});

	test("inactive patients only show with “Mostrar inativos”", async ({ page }) => {
		await openPatients(page, EXAMPLE);
		await expect(patientLinks(page, "Paciente Dois")).toHaveCount(1);
		await expect(patientLinks(page, "Paciente Inativo")).toHaveCount(0);
		await page.getByRole("switch", { name: "Mostrar inativos" }).click();
		await expect(patientLinks(page, "Paciente Inativo")).toHaveCount(1);
		await expect(
			patientRows(page, "Paciente Inativo").getByText("Inativo", { exact: true }),
		).toBeVisible();
	});

	test("an address of no patient answers “Página não encontrada”", async ({
		page,
		expectProblem,
	}) => {
		expectProblem(/HTTP 404: GET .*\/pacientes\/0199/);
		await page.goto(`/${EXAMPLE}/pacientes/01990000-0000-7000-8000-000000000000`);
		await expect(page.getByText("Página não encontrada")).toBeVisible();
		// The tab names the failure, never a patient: "Paciente" is not even left.
		await expect(page).toHaveTitle(`Página não encontrada · ${CLINIC.name} · GCOP`);
		// The clinic's header and navigation stay.
		await expect(page.getByRole("button", { name: "Sair" }).first()).toBeVisible();
	});
});

test.describe("registration dialog", () => {
	test("a repeated name warns with the homonym and saves on “Cadastrar mesmo assim”", async ({
		page,
	}, testInfo) => {
		const name = ownName(testInfo);
		await registerPatient(page, WORKSHOP, { name, guardianName: "Responsável Único" });
		await openPatients(page, WORKSHOP);
		// Case and accents do not make it another name.
		const dialog = await startPatient(page, { name: name.toUpperCase() });
		await dialog.getByRole("button", { name: "Cadastrar" }).click();
		const warning = dialog.getByRole("alert");
		await expect(warning).toContainText("Já existe paciente com esse nome:");
		await expect(warning.getByRole("link", { name })).toBeVisible();
		await expect(warning).toContainText("Resp. Responsável Único");
		await dialog.getByRole("button", { name: "Cadastrar mesmo assim" }).click();
		await expect(page.getByText("Paciente cadastrado.")).toBeVisible();
		await searchPatients(page, name);
		await expect(patientLinks(page, name)).toHaveCount(1);
		await expect(
			page.getByRole("link", { name: name.toUpperCase(), exact: true }),
		).toHaveCount(1);
	});

	test("on a 360×640 screen the homonym warning keeps its action in sight @phone-only", async ({
		page,
	}, testInfo) => {
		const name = ownName(testInfo);
		await registerPatient(page, WORKSHOP, { name, guardianName: "Responsável Único" });
		await page.setViewportSize({ width: 360, height: 640 });
		await openPatients(page, WORKSHOP);
		const dialog = await startPatient(page, { name });
		await dialog.getByRole("button", { name: "Cadastrar" }).click();
		await expect(dialog.getByRole("alert")).toContainText(
			"Já existe paciente com esse nome:",
		);
		await expect(
			dialog.getByRole("button", { name: "Cadastrar mesmo assim" }),
		).toBeInViewport();
		await dialog.getByRole("button", { name: "Cancelar" }).click();
		await expect(dialog).toBeHidden();
	});

	test("typing another name takes the warning back", async ({ page }, testInfo) => {
		const name = ownName(testInfo);
		await registerPatient(page, WORKSHOP, { name });
		await openPatients(page, WORKSHOP);
		const dialog = await startPatient(page, { name });
		await dialog.getByRole("button", { name: "Cadastrar" }).click();
		await expect(
			dialog.getByRole("button", { name: "Cadastrar mesmo assim" }),
		).toBeVisible();
		await fillPatient(dialog, { name: `${name} Filho` });
		await expect(dialog.getByRole("alert")).toHaveCount(0);
		await expect(
			dialog.getByRole("button", { name: "Cadastrar", exact: true }),
		).toBeVisible();
	});

	test("with something typed, Escape asks “Descartar alterações?”", async ({
		page,
	}) => {
		await openPatients(page, WORKSHOP);
		const dialog = await startPatient(page, { name: "Paciente Que Não Fica" });
		await page.keyboard.press("Escape");
		const question = dialog.getByRole("alertdialog", { name: "Descartar alterações?" });
		await question.getByRole("button", { name: "Continuar editando" }).click();
		await expect(dialog.getByLabel("Nome", { exact: true })).toHaveValue(
			"Paciente Que Não Fica",
		);
		await page.keyboard.press("Escape");
		await question.getByRole("button", { name: "Descartar" }).click();
		await expect(dialog).toBeHidden();
		// Nothing typed: the dialog closes at once.
		await page.getByRole("button", { name: "Novo paciente" }).click();
		await expect(patientDialog(page).getByLabel("Nome", { exact: true })).toHaveValue(
			"",
		);
		await page.keyboard.press("Escape");
		await expect(patientDialog(page)).toBeHidden();
	});
});

test.describe("ficha", () => {
	test("edits the patient and warns when renaming onto another patient", async ({
		page,
	}, testInfo) => {
		const taken = ownName(testInfo);
		const name = ownName(testInfo);
		await registerPatient(page, WORKSHOP, { name: taken });
		await registerPatient(page, WORKSHOP, { name });
		await page.getByRole("button", { name: "Editar" }).click();
		const dialog = patientDialog(page, "Editar paciente");
		await fillPatient(dialog, {
			guardianName: "Responsável Editado",
			guardianPhone: "11 91234 5678",
		});
		await dialog.getByRole("button", { name: "Salvar" }).click();
		await expect(page.getByText("Paciente salvo.")).toBeVisible();
		await expect(figureOf(page, "WhatsApp do responsável")).toHaveText(
			"(11) 91234-5678",
		);

		await page.getByRole("button", { name: "Editar" }).click();
		await expect(dialog.getByLabel("Responsável", { exact: true })).toHaveValue(
			"Responsável Editado",
		);
		await fillPatient(dialog, { name: taken });
		await dialog.getByRole("button", { name: "Salvar" }).click();
		await expect(dialog.getByRole("alert")).toContainText(
			"Já existe paciente com esse nome:",
		);
		await dialog.getByRole("button", { name: "Salvar mesmo assim" }).click();
		await expect(page.getByRole("heading", { name: taken, level: 1 })).toBeVisible();
	});

	test("an edit over a copy changed in another tab is refused", async ({
		page,
		context,
	}, testInfo) => {
		const name = ownName(testInfo);
		await registerPatient(page, WORKSHOP, { name });
		const otherTab = await context.newPage();
		await otherTab.goto(page.url());
		await page.getByRole("button", { name: "Editar" }).click();
		const stale = patientDialog(page, "Editar paciente");
		await fillPatient(stale, { guardianName: "Responsável Da Aba Antiga" });

		await otherTab.getByRole("button", { name: "Editar" }).click();
		const fresh = patientDialog(otherTab, "Editar paciente");
		await fillPatient(fresh, { guardianName: "Responsável Da Outra Aba" });
		await fresh.getByRole("button", { name: "Salvar" }).click();
		await expect(otherTab.getByText("Paciente salvo.")).toBeVisible();

		await stale.getByRole("button", { name: "Salvar" }).click();
		await expect(stale.getByRole("alert")).toContainText(CONFLICT);
		await stale.getByRole("button", { name: "Recarregar" }).click();
		await expect(stale).toBeHidden();
		await expect(figureOf(page, "Responsável")).toHaveText("Responsável Da Outra Aba");
	});

	test("deactivates and reactivates a patient without follow-ups", async ({
		page,
	}, testInfo) => {
		const name = ownName(testInfo);
		await registerPatient(page, WORKSHOP, { name });
		await page.getByRole("button", { name: "Desativar" }).click();
		await expect(page.getByText("Paciente desativado.")).toBeVisible();
		await expect(page.getByRole("button", { name: "Reativar" })).toBeVisible();
		// Inactive: no new entry and no new follow-up from the ficha.
		await expect(page.getByRole("link", { name: "Novo lançamento" })).toHaveCount(0);
		await expect(page.getByRole("button", { name: "Novo retorno" })).toHaveCount(0);

		await openPatients(page, WORKSHOP);
		await searchPatients(page, name);
		await expect(page.getByText("Nenhum paciente encontrado.")).toBeVisible();
		await page.getByRole("switch", { name: "Mostrar inativos" }).click();
		await patientLinks(page, name).click();
		await page.getByRole("button", { name: "Reativar" }).click();
		await expect(page.getByText("Paciente reativado.")).toBeVisible();
		await expect(page.getByRole("button", { name: "Novo retorno" })).toBeVisible();
	});

	test("deactivating with open follow-ups says how many and leaves them open by default", async ({
		page,
	}, testInfo) => {
		await registerPatient(page, WORKSHOP, { name: ownName(testInfo) });
		await planFollowUp(page, { dueDate: "2027-03-20" });
		await planFollowUp(page, {});
		await page.getByRole("button", { name: "Desativar" }).click();
		const dialog = page.getByRole("dialog", { name: "Desativar paciente?" });
		await expect(dialog).toContainText("Este paciente tem 2 retornos em aberto.");
		const close = dialog.getByRole("checkbox", {
			name: /Marcar os 2 retornos em aberto como “Desistiu”/,
		});
		await expect(close).not.toBeChecked();
		await dialog.getByRole("button", { name: "Desativar" }).click();
		await expect(page.getByText("Paciente desativado.", { exact: true })).toBeVisible();
		await expect(
			page.getByText(STATUS_LABELS.unscheduled, { exact: true }),
		).toHaveCount(2);
		// Still open: each keeps its one-tap buttons.
		await expect(page.getByRole("button", { name: "Compareceu" })).toHaveCount(2);
	});

	test("deactivating can mark the open follow-ups as “Desistiu”", async ({
		page,
	}, testInfo) => {
		await registerPatient(page, WORKSHOP, { name: ownName(testInfo) });
		await planFollowUp(page, { dueDate: "2027-03-20" });
		await page.getByRole("button", { name: "Desativar" }).click();
		const dialog = page.getByRole("dialog", { name: "Desativar paciente?" });
		await expect(dialog).toContainText("Este paciente tem 1 retorno em aberto.");
		await dialog
			.getByRole("checkbox", { name: /Marcar o retorno em aberto como “Desistiu”/ })
			.check();
		await dialog.getByRole("button", { name: "Desativar" }).click();
		await expect(
			page.getByText("Paciente desativado. 1 retorno marcado como “Desistiu”."),
		).toBeVisible();
		await expect(page.getByText(STATUS_LABELS.dropped, { exact: true })).toHaveCount(1);
		await expect(
			page.getByText(STATUS_LABELS.unscheduled, { exact: true }),
		).toHaveCount(0);
		await expect(page.getByRole("button", { name: "Compareceu" })).toHaveCount(0);
	});

	test("deletes a patient only while nothing points to it", async ({
		page,
	}, testInfo) => {
		const kept = ownName(testInfo);
		await registerPatient(page, WORKSHOP, { name: kept });
		await planFollowUp(page, {});
		await expect(page.getByText(NOT_DELETABLE)).toBeVisible();
		await expect(
			page.getByRole("button", { name: "Excluir", exact: true }),
		).toHaveCount(0);

		const name = ownName(testInfo);
		await registerPatient(page, WORKSHOP, { name });
		await expect(page.getByText(NOT_DELETABLE)).toHaveCount(0);
		await page.getByRole("button", { name: "Excluir", exact: true }).click();
		const dialog = page.getByRole("dialog", { name: "Excluir paciente?" });
		await dialog.getByRole("button", { name: "Excluir" }).click();
		await expect(page.getByText("Paciente excluído.")).toBeVisible();
		await expect(page.getByRole("heading", { name: "Pacientes" })).toBeVisible();
		await page.getByRole("switch", { name: "Mostrar inativos" }).click();
		await searchPatients(page, name);
		await expect(page.getByText("Nenhum paciente encontrado.")).toBeVisible();
	});

	test("shows the patient's entries, newest first, and follow-ups", async ({
		page,
	}) => {
		const entries = ENTRIES.filter((entry) => entry.patient === "teste1").sort((a, b) =>
			b.date.localeCompare(a.date),
		);
		const followUps = FOLLOW_UPS.filter((followUp) => followUp.patient === "teste1");
		await openSeededFicha(page);
		const rows = page
			.getByRole("listitem")
			.filter({ hasText: /Recebido|Nada recebido/ });
		await expect(rows).toHaveCount(entries.length);
		for (const [index, entry] of entries.entries()) {
			const row = rows.nth(index);
			await expect(row).toContainText(brDate(entry.date));
			await expect(row).toContainText(brl(entry.amount));
			await expect(row).toContainText(settlementOf(entry.key).status);
		}
		for (const followUp of followUps) {
			const due = `Previsto para ${brDate(followUp.dueDate ?? "")}`;
			const row = page.getByRole("listitem").filter({ hasText: due });
			await expect(row).toContainText(STATUS_LABELS[followUp.status]);
		}
		await expect(page.getByText(NOT_DELETABLE)).toBeVisible();
	});

	test("the ficha plans a follow-up for the patient without asking who", async ({
		page,
	}, testInfo) => {
		const name = ownName(testInfo);
		await registerPatient(page, WORKSHOP, { name });
		await page.getByRole("button", { name: "Novo retorno" }).click();
		const dialog = followUpDialog(page);
		await expect(dialog.getByText(name, { exact: true })).toBeVisible();
		await expect(dialog.getByRole("searchbox")).toHaveCount(0);
		await dialog.getByRole("button", { name: "Cancelar" }).click();
		await expect(page.getByText("Nenhum retorno para este paciente.")).toBeVisible();
	});
});
