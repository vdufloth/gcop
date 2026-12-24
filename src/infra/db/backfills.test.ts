import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
	createPatient,
	getPatient,
	searchPatients,
	updatePatient,
} from "../../core/use-cases/patients.ts";
import { createTestApp } from "../../test-support/test-app.ts";
import { backfillGuardianSearchNames, syncPatientContacts } from "./backfills.ts";
import { patientGuardians, patients } from "./schema.ts";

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

describe("syncPatientContacts", () => {
	it("gives the guardian saved before the table a row of its own, once", async () => {
		const app = createTestApp();
		const context = await app.seedClinic("exemplo", "user-1");
		const other = await app.seedClinic("outra", "user-2");
		const register = async (as: typeof context, fields: Record<string, string>) => {
			const made = await createPatient(app.repos, as, fields);
			if (made.status !== "created") throw new Error("not created");
			return made.id;
		};
		const both = await register(context, {
			name: "Paciente Antigo",
			guardianName: "Responsável Antigo",
			guardianPhone: "11987654321",
		});
		const onlyPhone = await register(other, {
			name: "Paciente Da Outra",
			guardianPhone: "1134567890",
		});
		const nobody = await register(context, { name: "Paciente Sem Responsável" });
		// As the database looks right after migration 0004.
		await app.db.delete(patientGuardians);

		expect(syncPatientContacts(app.db)).toBe(2);
		const guardians = async (as: typeof context, id: string) =>
			(await getPatient(app.repos, as, { id })).guardians;
		expect(await guardians(context, both)).toMatchObject([
			{
				relationship: "unknown",
				name: "Responsável Antigo",
				phone: "11987654321",
				isContact: true,
			},
		]);
		expect(await guardians(other, onlyPhone)).toMatchObject([
			{ name: null, phone: "1134567890", isContact: true },
		]);
		expect(await guardians(context, nobody)).toEqual([]);

		// Someone takes the guardian out: the next deploy does not bring it back.
		await updatePatient(app.repos, context, {
			id: both,
			version: 1,
			name: "Paciente Antigo",
			guardians: [],
		});
		expect(syncPatientContacts(app.db)).toBe(0);
		expect(await guardians(context, both)).toEqual([]);
	});

	it("follows what the version before the table wrote after a rolled back deploy", async () => {
		const app = createTestApp();
		const context = await app.seedClinic("exemplo", "user-1");
		const register = async (name: string, guardian: Record<string, string>) => {
			const made = await createPatient(app.repos, context, { name });
			if (made.status !== "created") throw new Error("not created");
			await updatePatient(app.repos, context, {
				id: made.id,
				version: 1,
				name,
				guardians: [
					{ relationship: "mother", isContact: true, ...guardian },
					{ relationship: "father", name: "Pai Teste" },
				],
			});
			return made.id;
		};
		const changed = await register("Paciente Um", { name: "Mãe Um", email: "a@b.com" });
		const cleared = await register("Paciente Dois", { name: "Mãe Dois" });
		const untouched = await register("Paciente Três", { name: "Mãe Três" });
		// The old version knows only the columns of `patients`.
		const oldVersionWrites = (id: string, guardianName: string | null) =>
			app.db
				.update(patients)
				.set({ guardianName, guardianPhone: guardianName ? "11900000000" : null })
				.where(eq(patients.id, id));
		await oldVersionWrites(changed, "Mãe Nova");
		await oldVersionWrites(cleared, null);

		expect(syncPatientContacts(app.db)).toBe(2);
		const guardians = async (id: string) =>
			(await getPatient(app.repos, context, { id })).guardians;
		expect(await guardians(changed)).toMatchObject([
			{
				relationship: "mother",
				name: "Mãe Nova",
				phone: "11900000000",
				email: "a@b.com",
				isContact: true,
			},
			{ name: "Pai Teste", isContact: false },
		]);
		expect(await guardians(cleared)).toMatchObject([{ name: "Pai Teste" }]);
		expect(await guardians(untouched)).toMatchObject([
			{ name: "Mãe Três" },
			{ name: "Pai Teste" },
		]);
		expect(syncPatientContacts(app.db)).toBe(0);
	});
});
