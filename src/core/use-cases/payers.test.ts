import { beforeEach, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import type { ClinicContext } from "./context.ts";
import { createPayer, listPayers, setPayerActive, updatePayer } from "./payers.ts";

let app: TestApp;
let context: ClinicContext;
let other: ClinicContext;

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	other = await app.seedClinic("outra", "user-2");
});

describe("payers", () => {
	it("creates, lists by name, edits and deactivates", async () => {
		const city = await createPayer(app.repos, context, {
			name: " Prefeitura Exemplo ",
			notes: " Contrato de horas. ",
		});
		const school = await createPayer(app.repos, context, { name: "Escola Exemplo" });
		await updatePayer(app.repos, context, {
			id: school.id,
			name: "Escola Modelo",
			notes: "",
		});
		await setPayerActive(app.repos, context, { id: city.id, active: false });

		expect(await listPayers(app.repos, context)).toEqual([
			{ id: school.id, name: "Escola Modelo", notes: null, active: true },
			{
				id: city.id,
				name: "Prefeitura Exemplo",
				notes: "Contrato de horas.",
				active: false,
			},
		]);
		expect(await listPayers(app.repos, context, { activeOnly: true })).toMatchObject([
			{ id: school.id },
		]);

		await setPayerActive(app.repos, context, { id: city.id, active: true });
		expect(await listPayers(app.repos, context, { activeOnly: true })).toHaveLength(2);
	});

	it("rejects an empty or repeated name", async () => {
		const { id } = await createPayer(app.repos, context, {
			name: "Prefeitura Exemplo",
		});
		const second = await createPayer(app.repos, context, { name: "Escola Exemplo" });
		await expect(createPayer(app.repos, context, { name: " " })).rejects.toThrow();
		await expect(
			createPayer(app.repos, context, { name: "PREFEITURA exemplo" }),
		).rejects.toMatchObject({ code: "invalid" });
		await expect(
			updatePayer(app.repos, context, { id: second.id, name: "prefeitura exemplo" }),
		).rejects.toMatchObject({ code: "invalid" });
		await updatePayer(app.repos, context, { id, name: "Prefeitura Exemplo" });
	});

	it("does not let another clinic read or change a payer", async () => {
		const { id } = await createPayer(app.repos, context, {
			name: "Prefeitura Exemplo",
			notes: "Nota original.",
		});

		expect(await listPayers(app.repos, other)).toEqual([]);
		expect(await app.repos.payers.findById(other.clinic.id, id)).toBeNull();
		await expect(
			updatePayer(app.repos, other, { id, name: "Invadido" }),
		).rejects.toMatchObject({ code: "not_found" });
		await expect(
			setPayerActive(app.repos, other, { id, active: false }),
		).rejects.toMatchObject({ code: "not_found" });
		await app.repos.payers.update(other.clinic.id, id, { name: "Invadido" });
		expect(await listPayers(app.repos, context)).toEqual([
			{ id, name: "Prefeitura Exemplo", notes: "Nota original.", active: true },
		]);
		// The same name is free in the other clinic.
		await createPayer(app.repos, other, { name: "Prefeitura Exemplo" });
	});
});
