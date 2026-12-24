import { beforeEach, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import type { ClinicContext } from "./context.ts";
import {
	createPatient,
	getPatient,
	searchPatientChoices,
	searchPatients,
	setPatientActive,
	type UpdatePatientInput,
	updatePatient,
} from "./patients.ts";

let app: TestApp;
let context: ClinicContext;
let id: string;

const MOTHER = {
	relationship: "mother",
	name: " Mãe Teste ",
	profession: "Professora",
	workplace: "Escola Exemplo",
	cpf: "529.982.247-25",
	phone: "(11) 98765-4321",
	email: "mae@example.com",
	isContact: true,
} as const;
const FATHER = { relationship: "father", name: "Pai Teste" } as const;

/** Saves the full registration over the current version. */
async function save(fields: Partial<UpdatePatientInput>) {
	const { version, name } = await getPatient(app.repos, context, { id });
	return updatePatient(app.repos, context, {
		id,
		version,
		name,
		guardians: [],
		...fields,
	});
}

const registered = () => getPatient(app.repos, context, { id });

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	const made = await createPatient(app.repos, context, { name: "Paciente Teste" });
	if (made.status !== "created") throw new Error("not created");
	id = made.id;
});

describe("the full registration", () => {
	it("stores numbers as digits and blanks as null", async () => {
		await save({
			sex: "female",
			cpf: "123.456.789-09",
			zipCode: "01310-100",
			address: " Rua Exemplo ",
			addressNumber: "100 B",
			district: "",
			city: "Cidade Teste",
			guardians: [MOTHER, FATHER],
		});
		expect(await registered()).toMatchObject({
			sex: "female",
			cpf: "12345678909",
			zipCode: "01310100",
			address: "Rua Exemplo",
			addressNumber: "100 B",
			district: null,
			city: "Cidade Teste",
			guardians: [
				{ ...MOTHER, name: "Mãe Teste", cpf: "52998224725", phone: "11987654321" },
				{ ...FATHER, phone: null, isContact: false },
			],
		});
	});

	it("copies the contact to the patient, for lists and search", async () => {
		await save({ guardians: [MOTHER, FATHER] });
		expect(await registered()).toMatchObject({
			guardianName: "Mãe Teste",
			guardianPhone: "11987654321",
		});
		await save({
			guardians: [
				{ ...MOTHER, isContact: false },
				{ ...FATHER, isContact: true },
			],
		});
		expect(await registered()).toMatchObject({
			guardianName: "Pai Teste",
			guardianPhone: null,
		});
		const found = async (query: string) =>
			(await searchPatients(app.repos, context, { query })).patients.length;
		expect([await found("pai teste"), await found("mae teste")]).toEqual([1, 0]);
	});

	it("replaces the guardians, and clears the copy with the last one", async () => {
		await save({ guardians: [MOTHER, FATHER] });
		await save({ guardians: [] });
		expect(await registered()).toMatchObject({
			guardians: [],
			guardianName: null,
			guardianPhone: null,
		});
	});

	it("keeps personal data out of the list", async () => {
		await save({ cpf: "123.456.789-09", city: "Cidade Teste", guardians: [MOTHER] });
		const [listed] = (await searchPatients(app.repos, context, {})).patients;
		const [choice] = await searchPatientChoices(app.repos, context, {});
		const again = await createPatient(app.repos, context, { name: "Paciente Teste" });
		const [homonym] = again.status === "duplicate" ? again.matches : [];
		const shared = [
			"active",
			"birthDate",
			"guardianName",
			"guardianPhone",
			"id",
			"name",
			"notes",
			"version",
		];
		expect(Object.keys(choice ?? {}).sort()).toEqual(shared);
		expect(Object.keys(homonym ?? {}).sort()).toEqual(shared);
		expect(Object.keys(listed ?? {}).sort()).toEqual(
			[...shared, "lastAppointment", "nextFollowUp"].sort(),
		);
	});

	it("deactivating keeps the registration", async () => {
		await save({ city: "Cidade Teste", guardians: [MOTHER] });
		await setPatientActive(app.repos, context, { id, active: false });
		expect(await registered()).toMatchObject({
			city: "Cidade Teste",
			guardians: [{ name: "Mãe Teste" }],
		});
	});
});

describe("what the full registration refuses", () => {
	it.each([
		["cpf", { cpf: "123.456.789-00" }, "CPF do paciente inválido."],
		["zip code", { zipCode: "123" }, "CEP inválido: são 8 números."],
		["sex", { sex: "x" }, "Sexo inválido."],
		[
			"house number",
			{ addressNumber: "1".repeat(21) },
			"O número deve ter no máximo 20",
		],
		["guardian's cpf", { guardians: [{ ...MOTHER, cpf: "1" }] }, "CPF do responsável"],
		["guardian's phone", { guardians: [{ ...MOTHER, phone: "1" }] }, "Celular do resp"],
		["guardian's e-mail", { guardians: [{ ...MOTHER, email: "mae@" }] }, "E-mail do"],
		["relationship", { guardians: [{ relationship: "vizinha" }] }, "Parentesco"],
		[
			"two contacts",
			{ guardians: [MOTHER, { ...FATHER, isContact: true }] },
			"Escolha só um responsável",
		],
		["too many", { guardians: Array(7).fill(FATHER) }, "São no máximo 6"],
		["no guardians sent", { guardians: undefined }, "Informe os responsáveis."],
	])("a wrong %s, saving nothing", async (_case, fields, message) => {
		await expect(save(fields as Partial<UpdatePatientInput>)).rejects.toThrow(message);
		expect(await registered()).toMatchObject({ version: 1, guardians: [] });
	});

	it("a stale version, keeping the guardians of who saved first", async () => {
		await save({ guardians: [MOTHER] });
		await expect(save({ version: 1, guardians: [FATHER] })).rejects.toMatchObject({
			code: "conflict",
		});
		expect((await registered()).guardians).toMatchObject([{ name: "Mãe Teste" }]);
	});
});

describe("between clinics", () => {
	it("neither reads nor replaces another clinic's guardians", async () => {
		await save({ guardians: [MOTHER] });
		const other = await app.seedClinic("outra", "user-2");
		await expect(getPatient(app.repos, other, { id })).rejects.toMatchObject({
			code: "not_found",
		});
		await app.repos.patients.replaceGuardians(other.clinic.id, id, []);
		expect((await registered()).guardians).toHaveLength(1);
		// The database itself refuses a guardian under the wrong clinic.
		const [mother] = (await registered()).guardians;
		await expect(
			app.repos.patients.replaceGuardians(other.clinic.id, id, mother ? [mother] : []),
		).rejects.toThrow();
	});
});
