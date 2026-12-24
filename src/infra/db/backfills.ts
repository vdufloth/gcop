import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { newId } from "../../core/domain/id.ts";
import { searchKey } from "../../core/domain/text.ts";
import type { Db } from "./client.ts";
import { patientGuardians, patients } from "./schema.ts";

/*
 * Data a migration cannot fill with SQL alone, because it needs the app's own
 * rules (accents and punctuation, `searchKey`; ids, `newId`). Each step only touches the rows
 * still missing the value, so running it again is a no-op; `runMigrations`
 * runs them after the migrations. Like `migrate.ts`, this file uses the SQLite
 * driver directly (synchronous `transaction`, `.all()`, `.run()`): moving to
 * another database rewrites it with that dialect.
 */

/**
 * Fills `patients.guardian_search_name` for patients saved with a guardian
 * before the column existed (migration 0002). Answers how many were filled.
 *
 * Example: `backfillGuardianSearchNames(db)` → `0` on an up-to-date database.
 */
export function backfillGuardianSearchNames(db: Db): number {
	// One transaction: all rows or none, and one write to the disk.
	return db.transaction((tx) => {
		const missing = tx
			.select({ id: patients.id, guardianName: patients.guardianName })
			.from(patients)
			.where(and(isNotNull(patients.guardianName), isNull(patients.guardianSearchName)))
			.all();
		for (const { id, guardianName } of missing) {
			tx.update(patients)
				.set({ guardianSearchName: searchKey(guardianName ?? "") })
				.where(eq(patients.id, id))
				.run();
		}
		return missing.length;
	});
}

/**
 * Brings `patient_guardians` in line with the contact written on the patient
 * (`guardian_name`, `guardian_phone`). The app writes both together, so they
 * only differ when the version before the table (migration 0004) wrote last:
 * on the first upgrade, or after a deploy that was rolled back. Then the
 * patient has the newer contact, and the row follows it: created (of unknown
 * relationship), updated, or deleted when nothing is left in it. Answers how
 * many patients changed.
 *
 * Example: `syncPatientContacts(db)` → `0` on an up-to-date database.
 */
export function syncPatientContacts(db: Db): number {
	return db.transaction((tx) => {
		const stale = tx
			.select({
				clinicId: patients.clinicId,
				patientId: patients.id,
				name: patients.guardianName,
				phone: patients.guardianPhone,
				contact: patientGuardians,
			})
			.from(patients)
			.leftJoin(
				patientGuardians,
				and(
					eq(patientGuardians.clinicId, patients.clinicId),
					eq(patientGuardians.patientId, patients.id),
					eq(patientGuardians.isContact, true),
				),
			)
			.all()
			.filter(
				({ name, phone, contact }) =>
					name !== (contact?.name ?? null) || phone !== (contact?.phone ?? null),
			);
		for (const { clinicId, patientId, name, phone, contact } of stale) {
			if (contact === null) {
				tx.insert(patientGuardians)
					.values({
						id: newId(),
						clinicId,
						patientId,
						relationship: "unknown",
						name,
						phone,
						isContact: true,
						sortOrder: 0,
					})
					.run();
				continue;
			}
			const row = eq(patientGuardians.id, contact.id);
			const left = [name, phone, contact.cpf, contact.email];
			if ([...left, contact.profession, contact.workplace].some(Boolean)) {
				tx.update(patientGuardians).set({ name, phone }).where(row).run();
			} else {
				tx.delete(patientGuardians).where(row).run();
			}
		}
		return stale.length;
	});
}
