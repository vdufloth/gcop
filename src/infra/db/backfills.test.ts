import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createPatient, searchPatients } from "../../core/use-cases/patients.ts";
import { createTestApp } from "../../test-support/test-app.ts";
import { backfillGuardianSearchNames } from "./backfills.ts";
import { patients } from "./schema.ts";

describe("backfillGuardianSearchNames", () => {
	it("fills the guardian's search name of rows saved before the column, once", async () => {
		const app = createTestApp();
		const context = await app.seedClinic("exemplo", "user-1");
		await createPatient(app.repos, context, {
			name: "Paciente Antigo",
			guardianName: "Responsável Ãntigo",
		});
		await createPatient(app.repos, context, { name: "Paciente Sem Responsável" });
		// As a row saved before migration 0002 looks.
		await app.db
			.update(patients)
			.set({ guardianSearchName: null })
			.where(eq(patients.name, "Paciente Antigo"));
		const byGuardian = async () =>
			(await searchPatients(app.repos, context, { query: "responsavel antigo" }))
				.patients;
		expect(await byGuardian()).toHaveLength(0);

		expect(backfillGuardianSearchNames(app.db)).toBe(1);
		const [row] = await app.db
			.select({ key: patients.guardianSearchName })
			.from(patients)
			.where(eq(patients.name, "Paciente Antigo"));
		expect(row?.key).toBe("responsavel antigo");
		expect((await byGuardian()).map((patient) => patient.name)).toEqual([
			"Paciente Antigo",
		]);
		expect(backfillGuardianSearchNames(app.db)).toBe(0);
	});
});
