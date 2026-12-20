import { eq } from "drizzle-orm";
import type { ClinicLogoRepository } from "../../../core/ports/clinic-logo.ts";
import type { Db } from "../client.ts";
import { rejecting } from "../errors.ts";
import { clinicLogos } from "../schema.ts";

const logoColumns = {
	contentType: clinicLogos.contentType,
	bytes: clinicLogos.bytes,
	width: clinicLogos.width,
	height: clinicLogos.height,
	token: clinicLogos.token,
};

/** The driver answers a Buffer; the port promises plain bytes. */
function plainBytes<Row extends { bytes: Buffer }>(
	row: Row | undefined,
): (Omit<Row, "bytes"> & { bytes: Uint8Array }) | null {
	return row ? { ...row, bytes: new Uint8Array(row.bytes) } : null;
}

export function createClinicLogoRepository(db: Db): ClinicLogoRepository {
	return {
		async find(clinicId) {
			const [row] = await db
				.select(logoColumns)
				.from(clinicLogos)
				.where(eq(clinicLogos.clinicId, clinicId));
			return plainBytes(row);
		},
		async tokenOf(clinicId) {
			const [row] = await db
				.select({ token: clinicLogos.token })
				.from(clinicLogos)
				.where(eq(clinicLogos.clinicId, clinicId));
			return row?.token ?? null;
		},
		async findByToken(token) {
			const [row] = await db
				.select(logoColumns)
				.from(clinicLogos)
				.where(eq(clinicLogos.token, token));
			return plainBytes(row);
		},
		async insert(clinicId, logo) {
			const row = {
				clinicId,
				contentType: logo.contentType,
				bytes: Buffer.from(logo.bytes),
				byteSize: logo.bytes.length,
				width: logo.width,
				height: logo.height,
				token: logo.token,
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
