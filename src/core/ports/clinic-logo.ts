import type { LogoContentType } from "../domain/logo.ts";

/** The clinic's logo: one image per clinic, stored with the clinic's data. */
export interface ClinicLogo {
	contentType: LogoContentType;
	bytes: Uint8Array;
	width: number;
	height: number;
	/**
	 * Changes on every upload (a fresh id, never reused): the address of the
	 * image carries it, so a browser may keep each version for as long as it
	 * likes.
	 */
	version: string;
}

export interface ClinicLogoRepository {
	find(clinicId: string): Promise<ClinicLogo | null>;
	/** The stored logo's version without reading the image; null when there is none. */
	versionOf(clinicId: string): Promise<string | null>;
	/** Rejects a second logo for the clinic: remove the old one first. */
	insert(clinicId: string, logo: ClinicLogo): Promise<void>;
	/** Does nothing when the clinic has no logo. */
	remove(clinicId: string): Promise<void>;
}
