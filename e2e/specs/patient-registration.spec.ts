import type { TestInfo } from "@playwright/test";
import { CLINIC } from "../model/dataset.ts";
import { expect, test } from "../support/fixtures.ts";
import {
	openPatients,
	patientRows,
	registerPatient,
	searchPatients,
} from "../support/patient-screen.ts";
import {
	fillFields,
	guardianBlock,
	openRegistration,
	saveRegistration,
} from "../support/registration-screen.ts";
import { expectRefused, figureOf, uniqueName } from "../support/screen.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * "Editar cadastro": the patient's full registration, on a page of its own.
 * Each test registers a patient in "oficina-pacientes" and edits only that one.
 */

const WORKSHOP = WORKSHOPS.patients.slug;
const CONFLICT =
	"Este registro foi alterado em outra tela. Recarregue para ver a versão atual.";
const CONTACT = "Contato da clínica (recebe o WhatsApp)";

function ownName(testInfo: TestInfo): string {
	return uniqueName(testInfo, "Paciente Cadastro");
}

test("fills in the whole registration and shows it on the patient's page @phone", async ({
	page,
}, testInfo) => {
	const name = ownName(testInfo);
	await registerPatient(page, WORKSHOP, { name });
	await openRegistration(page);
	await expect(page).toHaveTitle(`Editar cadastro · ${WORKSHOPS.patients.name} · GCOP`);
	await page.getByLabel("Sexo").selectOption("Feminino");
	await fillFields(page, {
		"Data de nascimento": "2020-05-17",
		CPF: "12345678909",
		CEP: "01310100",
		Endereço: "Rua Exemplo",
		Número: "100",
		Bairro: "Bairro Teste",
		Cidade: "Cidade Teste",
	});
	await fillFields(guardianBlock(page, "Mãe"), {
		Nome: "Mãe Cadastro",
		Profissão: "Professora",
		"Local de trabalho": "Escola Exemplo",
		CPF: "52998224725",
		Celular: "11987654321",
		"E-mail": "mae@example.com",
	});
	await fillFields(guardianBlock(page, "Pai"), { Nome: "Pai Cadastro" });
	await page.getByRole("button", { name: "Adicionar outro responsável" }).click();
	const aunt = guardianBlock(page, "Outro responsável");
	await aunt.getByLabel("Parentesco").selectOption("Tia");
	await fillFields(aunt, { Nome: "Tia Cadastro" });
	await saveRegistration(page);

	await expect(figureOf(page, "Sexo")).toHaveText("Feminino");
	await expect(figureOf(page, "CPF")).toHaveText("123.456.789-09");
	await expect(figureOf(page, "Endereço")).toHaveText(
		"Rua Exemplo, 100, Bairro Teste, Cidade Teste, CEP 01310-100",
	);
	const mother = figureOf(page, "Mãe (contato)");
	for (const text of [
		"Mãe Cadastro",
		"(11) 98765-4321",
		"mae@example.com · CPF 529.982.247-25 · Professora · Escola Exemplo",
	]) {
		await expect(mother).toContainText(text);
	}
	await expect(figureOf(page, "Pai")).toHaveText("Pai Cadastro");
	await expect(figureOf(page, "Tia")).toHaveText("Tia Cadastro");

	// The form opens again with what was saved.
	await openRegistration(page);
	await expect(page.getByLabel("CEP")).toHaveValue("01310-100");
	await expect(guardianBlock(page, "Mãe").getByLabel("CPF")).toHaveValue(
		"529.982.247-25",
	);
	await expect(
		guardianBlock(page, "Outro responsável").getByLabel("Parentesco"),
	).toHaveValue("aunt");
});

test("the contact is who the list and the search show", async ({ page }, testInfo) => {
	const name = ownName(testInfo);
	const father = uniqueName(testInfo, "Pai Contato");
	await registerPatient(page, WORKSHOP, { name, guardianName: "Responsável Antigo" });
	await openRegistration(page);
	// Registered in a hurry: it comes first, waiting for the relationship.
	const old = guardianBlock(page, "Outro responsável");
	await expect(old.getByLabel("Nome")).toHaveValue("Responsável Antigo");
	await expect(old.getByRole("radio", { name: CONTACT })).toBeChecked();
	await old.getByLabel("Parentesco").selectOption("Mãe");
	const block = guardianBlock(page, "Pai");
	await fillFields(block, { Nome: father, Celular: "11912345678" });
	await block.getByRole("radio", { name: CONTACT }).check();
	await saveRegistration(page);
	await expect(figureOf(page, "Mãe")).toHaveText("Responsável Antigo");
	await expect(figureOf(page, "Pai (contato)")).toContainText(father);

	await openPatients(page, WORKSHOP);
	await searchPatients(page, father);
	await expect(patientRows(page, name)).toContainText("(11) 91234-5678");

	// Taking the contact out leaves the other guardian as the contact.
	await patientRows(page, name).getByRole("link").first().click();
	await openRegistration(page);
	await fillFields(guardianBlock(page, "Pai"), { Nome: "", Celular: "" });
	await saveRegistration(page);
	await expect(figureOf(page, "Mãe")).toHaveText("Responsável Antigo");
	await expect(figureOf(page, "Pai")).toHaveCount(0);
});

test("a wrong number is pointed out in its field and refused on saving @phone", async ({
	page,
}, testInfo) => {
	await registerPatient(page, WORKSHOP, { name: ownName(testInfo) });
	await openRegistration(page);
	const cpf = guardianBlock(page, "Pai").getByLabel("CPF");
	await cpf.fill("529.982.247-24");
	await page.getByLabel("Observações").click();
	await expect(guardianBlock(page, "Pai").getByText("CPF inválido.")).toBeVisible();
	await page.getByRole("button", { name: "Salvar" }).click();
	await expectRefused(cpf, "CPF inválido.");
	await expect(guardianBlock(page, "Pai").getByText("CPF inválido.")).toHaveCount(1);
	// It takes the person to the field to fix.
	await expect(cpf).toBeFocused();
	// Enter saves without leaving the field: the mistake is marked all the same.
	await cpf.fill("111");
	await cpf.press("Enter");
	await expect(guardianBlock(page, "Pai").getByText("CPF inválido.")).toBeVisible();
	await expect(cpf).toBeFocused();
	await cpf.fill("52998224725");
	await expect(guardianBlock(page, "Pai").getByText("CPF inválido.")).toHaveCount(0);
	await saveRegistration(page);
	await expect(figureOf(page, "Pai")).toContainText("CPF 529.982.247-25");
});

test("pressing “Salvar” straight from a wrong field saves nothing and says why @phone", async ({
	page,
}, testInfo) => {
	await registerPatient(page, WORKSHOP, { name: ownName(testInfo) });
	await openRegistration(page);
	const email = guardianBlock(page, "Pai").getByLabel("E-mail");
	await email.fill("pai@");
	// A held press: the message that shows up must not move the button away.
	await page.getByRole("button", { name: "Salvar" }).click({ delay: 120 });
	await expectRefused(email, "E-mail inválido.");
	await expect(email).toBeFocused();
});

test("a blank guardian picked as the contact is refused", async ({
	page,
}, testInfo) => {
	await registerPatient(page, WORKSHOP, { name: ownName(testInfo) });
	await openRegistration(page);
	const mother = guardianBlock(page, "Mãe");
	const father = guardianBlock(page, "Pai");
	await fillFields(mother, { Nome: "Mãe Preenchida" });
	await father.getByRole("radio", { name: CONTACT }).check();
	await page.getByRole("button", { name: "Salvar" }).click();
	const alert = page.getByRole("alert");
	await expect(alert).toContainText("O contato da clínica está em branco.");
	await expect(alert).toBeInViewport();
	await mother.getByRole("radio", { name: CONTACT }).check();
	await saveRegistration(page);
	await expect(figureOf(page, "Mãe")).toHaveText("Mãe Preenchida");
});

test("a registration takes up to six guardians", async ({ page }, testInfo) => {
	await registerPatient(page, WORKSHOP, { name: ownName(testInfo) });
	await openRegistration(page);
	const add = page.getByRole("button", { name: "Adicionar outro responsável" });
	const others = page.getByRole("group", { name: /^Outro responsável/ });
	for (let count = 1; count <= 4; count += 1) {
		await add.click();
		await expect(others).toHaveCount(count);
	}
	await expect(add).toHaveCount(0);
	await expect(page.getByText("São no máximo 6 responsáveis.")).toBeVisible();
	await expect(others.last().getByLabel("Parentesco")).toBeFocused();
	// Told apart by number; with nothing typed, one goes without a question.
	await expect(guardianBlock(page, "Outro responsável 2")).toBeVisible();
	await page.getByRole("button", { name: "Remover outro responsável 4" }).click();
	await expect(others).toHaveCount(3);
	await expect(add).toBeFocused();
});

test("removing an added guardian keeps it out of the registration", async ({
	page,
}, testInfo) => {
	await registerPatient(page, WORKSHOP, { name: ownName(testInfo) });
	await openRegistration(page);
	await page.getByRole("button", { name: "Adicionar outro responsável" }).click();
	const added = guardianBlock(page, "Outro responsável");
	await expect(added.getByLabel("Parentesco")).toBeFocused();
	await fillFields(added, { Nome: "Pessoa Errada" });
	await added.getByRole("radio", { name: CONTACT }).check();
	await added.getByRole("button", { name: "Remover" }).click();
	const question = page.getByRole("dialog");
	await expect(question).toContainText("Remover outro responsável?");
	await expect(question).toContainText("Pessoa Errada");
	await question.getByRole("button", { name: "Cancelar" }).click();
	await expect(added.getByLabel("Nome")).toHaveValue("Pessoa Errada");
	await added.getByRole("button", { name: "Remover" }).click();
	await question.getByRole("button", { name: "Remover" }).click();
	await expect(added).toHaveCount(0);
	await expect(
		page.getByRole("button", { name: "Adicionar outro responsável" }),
	).toBeFocused();
	await expect(
		guardianBlock(page, "Mãe").getByRole("radio", { name: CONTACT }),
	).toBeChecked();
	await saveRegistration(page);
	await expect(figureOf(page, "Responsável")).toHaveText("—");
});

test("renaming onto another patient warns before saving @phone", async ({
	page,
}, testInfo) => {
	const taken = ownName(testInfo);
	await registerPatient(page, WORKSHOP, { name: taken });
	await registerPatient(page, WORKSHOP, { name: ownName(testInfo) });
	await openRegistration(page);
	await fillFields(page, { Nome: taken });
	await page.getByRole("button", { name: "Salvar" }).click();
	await expect(page.getByRole("alert")).toContainText(
		"Já existe paciente com esse nome:",
	);
	await expect(page.getByRole("button", { name: "Salvar mesmo assim" })).toBeInViewport(
		{ ratio: 1 },
	);
	await saveRegistration(page, "Salvar mesmo assim");
	await expect(page.getByRole("heading", { name: taken, level: 1 })).toBeVisible();
});

test("an edit over a copy changed in another tab is refused", async ({
	page,
	context,
}, testInfo) => {
	await registerPatient(page, WORKSHOP, { name: ownName(testInfo) });
	const otherTab = await context.newPage();
	await otherTab.goto(page.url());
	await openRegistration(page);
	await fillFields(guardianBlock(page, "Mãe"), { Nome: "Mãe Da Aba Antiga" });
	await openRegistration(otherTab);
	await fillFields(guardianBlock(otherTab, "Mãe"), { Nome: "Mãe Da Outra Aba" });
	await saveRegistration(otherTab);

	await page.getByRole("button", { name: "Salvar" }).click();
	await expect(page.getByRole("alert")).toContainText(CONFLICT);
	await expect(page.getByRole("alert")).toContainText(
		"O que você digitou aqui será perdido.",
	);
	await page.getByRole("button", { name: "Recarregar" }).click();
	await expect(guardianBlock(page, "Mãe").getByLabel("Nome")).toHaveValue(
		"Mãe Da Outra Aba",
	);
	// Another form is on the screen: it starts from the top.
	await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
	expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test("leaving with something typed asks first", async ({ page }, testInfo) => {
	const name = ownName(testInfo);
	await registerPatient(page, WORKSHOP, { name });
	await openRegistration(page);
	await fillFields(page, { Cidade: "Cidade Que Não Fica" });
	page.once("dialog", (dialog) => dialog.dismiss());
	await page.getByRole("link", { name: "Cancelar" }).click();
	await expect(page.getByLabel("Cidade")).toHaveValue("Cidade Que Não Fica");
	page.once("dialog", (dialog) => dialog.accept());
	await page.getByRole("link", { name: "Cancelar" }).click();
	await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
	await expect(figureOf(page, "Endereço")).toHaveCount(0);
	// "Cancelar" went back: the form is not what "back" opens.
	await page.goBack();
	await expect(page.getByRole("heading", { name: "Pacientes" })).toBeVisible();
});

test("“Cancelar” on a form opened by its address leaves it behind too", async ({
	page,
}, testInfo) => {
	const name = ownName(testInfo);
	await registerPatient(page, WORKSHOP, { name });
	const patient = page.url();
	await page.goto(`/${WORKSHOP}/retornos`);
	await page.goto(`${patient.split("?")[0]}/editar`);
	await expect(page.getByRole("heading", { name: "Editar cadastro" })).toBeVisible();
	await page.getByRole("link", { name: "Cancelar" }).click();
	await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
	await page.goBack();
	await expect(page.getByRole("heading", { name: "Retornos", level: 1 })).toBeVisible();
});

test("everything refused is listed by “Salvar”, saying whose it is @phone", async ({
	page,
}, testInfo) => {
	await registerPatient(page, WORKSHOP, { name: ownName(testInfo) });
	await openRegistration(page);
	const birth = page.getByLabel("Data de nascimento");
	await birth.fill("2030-01-01");
	await guardianBlock(page, "Mãe").getByLabel("CPF").fill("111");
	await guardianBlock(page, "Pai").getByLabel("Celular").fill("987");
	await page.getByRole("button", { name: "Salvar" }).click();
	await expectRefused(birth, "Use uma data até 15/03/2027.");
	const left = page.getByRole("region", { name: "Falta corrigir" });
	await expect(left.getByRole("listitem")).toHaveText([
		"Paciente, Data de nascimentoUse uma data até 15/03/2027.",
		"Mãe, CPFCPF inválido.",
		"Pai, CelularInforme o DDD e o número.",
	]);
	await left.getByRole("button", { name: "Mãe, CPF" }).click();
	const cpf = guardianBlock(page, "Mãe").getByLabel("CPF");
	await expect(cpf).toBeFocused();
	await cpf.fill("");
	await expect(left.getByRole("listitem")).toHaveCount(2);
	await birth.fill("");
	await guardianBlock(page, "Pai").getByLabel("Celular").fill("");
	await expect(left).toHaveCount(0);
});

test("the contact without a phone number is told of the WhatsApp", async ({
	page,
}, testInfo) => {
	await registerPatient(page, WORKSHOP, { name: ownName(testInfo) });
	await openRegistration(page);
	const hint = "Sem celular não há como enviar WhatsApp.";
	const mother = guardianBlock(page, "Mãe");
	const father = guardianBlock(page, "Pai");
	await expect(mother.getByText(hint)).toBeVisible();
	await expect(father.getByText(hint)).toHaveCount(0);
	await father.getByRole("radio", { name: CONTACT }).check();
	await expect(mother.getByText(hint)).toHaveCount(0);
	await father.getByLabel("Celular").fill("11987654321");
	await expect(page.getByText(hint)).toHaveCount(0);
	// A guardian with only a phone number says that the name is missing.
	await saveRegistration(page);
	await expect(figureOf(page, "Pai")).toContainText("Sem nome");
});

test("the registration of no patient answers “Página não encontrada”", async ({
	page,
	expectProblem,
}) => {
	expectProblem(/HTTP 404: GET .*\/pacientes\/0199/);
	await page.goto(
		`/${CLINIC.slug}/pacientes/01990000-0000-7000-8000-000000000000/editar`,
	);
	await expect(page.getByText("Página não encontrada")).toBeVisible();
});

test("“back” after saving does not open the form again, and the tab is the one it left", async ({
	page,
}, testInfo) => {
	const name = ownName(testInfo);
	await registerPatient(page, WORKSHOP, { name });
	await page.getByRole("tab", { name: "Financeiro" }).click();
	await expect(page).toHaveURL(/tab=financeiro/);
	await openRegistration(page);
	await fillFields(page, { CPF: "12345678909" });
	await saveRegistration(page);
	await expect(
		page.getByRole("tab", { name: "Financeiro", selected: true }),
	).toBeVisible();
	await page.goBack();
	await expect(page).not.toHaveURL(/tab=|editar/);
	await page.goBack();
	await expect(page.getByRole("heading", { name: "Pacientes" })).toBeVisible();
});
