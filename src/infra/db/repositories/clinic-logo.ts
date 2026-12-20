import { eq } from "drizzle-orm";
import type { ClinicLogoRepository } from "../../../core/ports/clinic-logo.ts";
import type { Db } from "../client.ts";
import { rejecting } from "../errors.ts";
import { clinicLogos } from "../schema.ts";

export function createClinicLogoRepository(db: Db): ClinicLogoRepository {
	return {
		async find(clinicId) {
			const [row] = await db
				.select({
					contentType: clinicLogos.contentType,
					bytes: clinicLogos.bytes,
					width: clinicLogos.width,
					height: clinicLogos.height,
					version: clinicLogos.version,
				})
				.from(clinicLogos)
				.where(eq(clinicLogos.clinicId, clinicId));
			// The driver answers a Buffer; the port promises plain bytes.
			return row ? { ...row, bytes: new Uint8Array(row.bytes) } : null;
		},
		async versionOf(clinicId) {
			const [row] = await db
				.select({ version: clinicLogos.version })
				.from(clinicLogos)
				.where(eq(clinicLogos.clinicId, clinicId));
			return row?.version ?? null;
		},
		async insert(clinicId, logo) {
			const row = {
				clinicId,
				contentType: logo.contentType,
				bytes: Buffer.from(logo.bytes),
				byteSize: logo.bytes.length,
				width: logo.width,
				height: logo.height,
				version: logo.version,
			};
			await rejecting("unique", "A clínica já tem um logo.", () =>
				db.insert(clinicLogos).values(row),
			);
		},
		async remove(clinicId) {
			await db.delete(clinicLogos).where(eq(clinicLogos.clinicId, clinicId));
		},
	};
}
