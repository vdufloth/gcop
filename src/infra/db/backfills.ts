import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { searchKey } from "../../core/domain/text.ts";
import type { Db } from "./client.ts";
import { patients } from "./schema.ts";

/*
 * Data a migration cannot fill with SQL alone, because it needs the app's own
 * rules (accents and punctuation, `searchKey`). Each step only touches the rows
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
