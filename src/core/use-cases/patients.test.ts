import { beforeEach, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import type { ClinicContext } from "./context.ts";
import {
	createPatient,
	getPatient,
	PATIENT_SEARCH_LIMIT,
	searchPatients,
	updatePatient,
} from "./patients.ts";

let app: TestApp;
let context: ClinicContext;
let other: ClinicContext;

async function create(
	name: string,
	extra: Partial<Parameters<typeof createPatient>[2]> = {},
	as: ClinicContext = context,
): Promise<string> {
	const result = await createPatient(app.repos, as, { name, ...extra });
	if (result.status !== "created") throw new Error(`"${name}" was not created`);
	return result.id;
}

async function namesFor(query: string, as: ClinicContext = context) {
	const { patients } = await searchPatients(app.repos, as, { query });
	return patients.map((patient) => patient.name);
}

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	other = await app.seedClinic("outra", "user-2");
});

describe("createPatient and getPatient", () => {
	it("stores the record with normalized optional fields", async () => {
		const id = await create("  Paciente Teste ", {
			birthDate: "2020-05-17",
			guardianName: " Responsável Teste ",
			guardianPhone: "(11) 98765-4321",
			notes: "  Observação inventada. ",
		});
		expect(await getPatient(app.repos, context, { id })).toEqual({
			id,
			name: "Paciente Teste",
			birthDate: "2020-05-17",
			guardianName: "Responsável Teste",
			guardianPhone: "11987654321",
			notes: "Observação inventada.",
			active: true,
			version: 1,
			deletable: true,
			openFollowUps: 0,
		});
	});

	it("turns blank optional fields into null", async () => {
		const id = await create("Paciente Teste", {
			birthDate: "",
			guardianName: "  ",
			guardianPhone: "",
			notes: "",
		});
		expect(await getPatient(app.repos, context, { id })).toMatchObject({
			birthDate: null,
			guardianName: null,
			guardianPhone: null,
			notes: null,
		});
	});

	it("rejects an empty name, impossible or future birth dates and bad phones", async () => {
		const today = context.today;
		const nextYear = `${Number(today.slice(0, 4)) + 1}${today.slice(4, 8)}01`;
		for (const bad of [
			{ name: "  " },
			{ name: "Paciente Teste", birthDate: "2020-02-30" },
			{ name: "Paciente Teste", birthDate: "17/05/2020" },
			{ name: "Paciente Teste", birthDate: nextYear },
			{ name: "Paciente Teste", guardianPhone: "98765" },
		]) {
			await expect(createPatient(app.repos, context, bad)).rejects.toThrow();
		}
		expect(await namesFor("")).toEqual([]);
	});

	it("warns about a same-name patient and saves only after confirmation", async () => {
		const firstId = await create("João Teste");

		const warned = await createPatient(app.repos, context, { name: "joao  TESTE" });
		expect(warned).toMatchObject({
			status: "duplicate",
			matches: [{ id: firstId, name: "João Teste" }],
		});
		expect(await namesFor("")).toEqual(["João Teste"]);

		const confirmed = await createPatient(app.repos, context, {
			name: "joao  TESTE",
			allowDuplicate: true,
		});
		expect(confirmed.status).toBe("created");
		expect(await namesFor("")).toHaveLength(2);
	});

	it("does not warn about a same-name patient of another clinic", async () => {
		await create("Paciente Teste", {}, other);
		const result = await createPatient(app.repos, context, { name: "Paciente Teste" });
		expect(result.status).toBe("created");
	});
});

describe("searchPatients", () => {
	beforeEach(async () => {
		await create("Ângela Teste");
		await create("Joao Exemplo");
		await create("João Teste");
		await create("Maria da Conceição");
	});

	it("lists everyone by name when the query is empty", async () => {
		expect(await namesFor("")).toEqual([
			"Ângela Teste",
			"Joao Exemplo",
			"João Teste",
			"Maria da Conceição",
		]);
	});

	it("ignores case and accents on both sides", async () => {
		expect(await namesFor("joão")).toEqual(["Joao Exemplo", "João Teste"]);
		expect(await namesFor("JOAO")).toEqual(["Joao Exemplo", "João Teste"]);
		expect(await namesFor("angela")).toEqual(["Ângela Teste"]);
		expect(await namesFor("CONCEICAO")).toEqual(["Maria da Conceição"]);
		expect(await namesFor("  da   conceição ")).toEqual(["Maria da Conceição"]);
		expect(await namesFor("inexistente")).toEqual([]);
	});

	it("treats SQL wildcards as plain text", async () => {
		expect(await namesFor("jo_o")).toEqual([]);
		expect(await namesFor("j%o")).toEqual([]);
	});

	it("caps the list and says there is more", async () => {
		for (let index = 0; index < PATIENT_SEARCH_LIMIT; index++) {
			await create(`Paciente Lote ${index}`);
		}
		const result = await searchPatients(app.repos, context, { query: "" });
		expect(result.patients).toHaveLength(PATIENT_SEARCH_LIMIT);
		expect(result.hasMore).toBe(true);
		const narrowed = await searchPatients(app.repos, context, { query: "lote 1" });
		expect(narrowed.hasMore).toBe(false);
		expect(narrowed.patients).toHaveLength(11);
	});

	it("finds a patient by the new name after an edit", async () => {
		const id = await create("Paciente Antigo");
		await updatePatient(app.repos, context, {
			id,
			version: 1,
			name: "Paciente Renomeado",
			guardianPhone: "11 3456-7890",
		});
		expect(await namesFor("antigo")).toEqual([]);
		expect(await namesFor("renomeado")).toEqual(["Paciente Renomeado"]);
		expect(await getPatient(app.repos, context, { id })).toMatchObject({
			guardianPhone: "1134567890",
			birthDate: null,
		});
	});
});

describe("tenant isolation", () => {
	it("does not let another clinic search, read or change a patient", async () => {
		const id = await create("Paciente Teste", { notes: "Nota original." });

		expect(await namesFor("", other)).toEqual([]);
		expect(await namesFor("paciente", other)).toEqual([]);
		await expect(getPatient(app.repos, other, { id })).rejects.toMatchObject({
			code: "not_found",
		});
		await expect(
			updatePatient(app.repos, other, { id, version: 1, name: "Invadido" }),
		).rejects.toMatchObject({ code: "not_found" });
		// Even calling the repository directly with the wrong clinic changes nothing.
		await app.repos.patients.update(other.clinic.id, id, { name: "Invadido" }, 1);
		expect(await getPatient(app.repos, context, { id })).toMatchObject({
			name: "Paciente Teste",
			notes: "Nota original.",
		});
	});
});
