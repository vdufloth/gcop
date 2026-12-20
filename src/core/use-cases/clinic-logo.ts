import { z } from "zod";
import { isSecretToken, newSecretToken } from "../domain/id.ts";
import { checkLogo } from "../domain/logo.ts";
import type { ClinicLogo, Repositories } from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import "./shared.ts";

const NO_FILE = "Escolha uma imagem.";

export const saveClinicLogoInput = z.object({
	/** The file as it arrived. Its name and declared type are never looked at. */
	bytes: z.instanceof(Uint8Array, { error: NO_FILE }),
});

export type SaveClinicLogoInput = z.input<typeof saveClinicLogoInput>;

/** What the screens need to show the logo: enough to build its address. */
export interface ClinicLogoInfo {
	token: string;
	width: number;
	height: number;
}

/**
 * Stores the clinic's logo, replacing the one it had. The file must be a PNG,
 * a JPEG or a WebP by its own bytes, within `MAX_LOGO_BYTES` and
 * `MAX_LOGO_SIDE`. The image gets a new public token, so the old address
 * stops working at once.
 *
 * Example: `saveClinicLogo(repos, context, { bytes })` → `{ token: "9f86…",
 * width: 256, height: 128 }`.
 */
export async function saveClinicLogo(
	repos: Pick<Repositories, "transaction">,
	context: ClinicContext,
	rawInput: unknown,
): Promise<ClinicLogoInfo> {
	const { bytes } = saveClinicLogoInput.parse(rawInput);
	if (bytes.length === 0) throw new DomainError("invalid", NO_FILE);
	const checked = checkLogo(bytes);
	if ("problem" in checked) throw new DomainError("invalid", checked.problem);
	const logo: ClinicLogo = { ...checked.image, bytes, token: newSecretToken() };
	await repos.transaction(async (tx) => {
		await tx.clinicLogos.remove(context.clinic.id);
		await tx.clinicLogos.insert(context.clinic.id, logo);
	});
	return { token: logo.token, width: logo.width, height: logo.height };
}

/** Removes the clinic's logo (its address stops working); the screens go back to the clinic's name. */
export async function removeClinicLogo(
	repos: Pick<Repositories, "clinicLogos">,
	context: ClinicContext,
): Promise<void> {
	await repos.clinicLogos.remove(context.clinic.id);
}

/** The clinic's logo with its image, or null when it has none. */
export async function getClinicLogo(
	repos: Pick<Repositories, "clinicLogos">,
	context: ClinicContext,
): Promise<ClinicLogo | null> {
	return repos.clinicLogos.find(context.clinic.id);
}

/**
 * The public token of the clinic's logo, or null when it has none: what a
 * screen needs to point an `<img>` at it (`publicLogoPath`), without reading
 * the image.
 *
 * Example: `getClinicLogoToken(repos, context)` → `"9f86…"`.
 */
export async function getClinicLogoToken(
	repos: Pick<Repositories, "clinicLogos">,
	context: ClinicContext,
): Promise<string | null> {
	return repos.clinicLogos.tokenOf(context.clinic.id);
}

/**
 * The logo behind a public address, or null when `rawToken` is not the
 * current token of any clinic's logo (malformed, replaced, removed). Needs
 * no session: the logo is the clinic's public branding, never patient data.
 *
 * Example: `findPublicLogo(repos, "9f86…")` → `{ contentType: "image/png", … }`.
 */
export async function findPublicLogo(
	repos: Pick<Repositories, "clinicLogos">,
	rawToken: unknown,
): Promise<ClinicLogo | null> {
	if (!isSecretToken(rawToken)) return null;
	return repos.clinicLogos.findByToken(rawToken);
}
