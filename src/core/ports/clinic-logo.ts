import type { LogoContentType } from "../domain/logo.ts";

/** The clinic's logo: one image per clinic, stored with the clinic's data. */
export interface ClinicLogo {
	contentType: LogoContentType;
	bytes: Uint8Array;
	width: number;
	height: number;
	/**
	 * The image's public address token (`newSecretToken`): new on every
	 * upload, gone with the image on removal. It is the whole address of the
	 * image (`/api/logos/<token>`), which works without a session so the login
	 * can show the logo; a browser may keep each token's image for good.
	 */
	token: string;
}

export interface ClinicLogoRepository {
	find(clinicId: string): Promise<ClinicLogo | null>;
	/** The stored logo's token without reading the image; null when there is none. */
	tokenOf(clinicId: string): Promise<string | null>;
	/**
	 * The logo whose current token is `token`, from any clinic, or null. The
	 * one lookup not scoped by a clinic: the logo is public branding, and a
	 * token replaced on every upload and removal ends the old images.
	 */
	findByToken(token: string): Promise<ClinicLogo | null>;
	/** Rejects a second logo for the clinic: remove the old one first. */
	insert(clinicId: string, logo: ClinicLogo): Promise<void>;
	/** Does nothing when the clinic has no logo. */
	remove(clinicId: string): Promise<void>;
}
