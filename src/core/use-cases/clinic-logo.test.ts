import { beforeEach, describe, expect, it } from "vitest";
import {
	jpegHeader,
	pngImage,
	svgFile,
	textFile,
	webpHeader,
} from "../../test-support/images.ts";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import { LOGO_NOT_AN_IMAGE, LOGO_TOO_HEAVY, MAX_LOGO_BYTES } from "../domain/logo.ts";
import {
	findPublicLogo,
	getClinicLogo,
	getClinicLogoToken,
	removeClinicLogo,
	saveClinicLogo,
} from "./clinic-logo.ts";
import type { ClinicContext } from "./context.ts";

let app: TestApp;
let context: ClinicContext;
let other: ClinicContext;

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	other = await app.seedClinic("outra", "user-2");
});

describe("clinic logo", () => {
	it("stores the image with the type and size read from its bytes", async () => {
		const bytes = pngImage(64, 32);
		const saved = await saveClinicLogo(app.repos, context, { bytes });

		expect(saved).toEqual({
			token: expect.stringMatching(/^[0-9a-f]{64}$/),
			width: 64,
			height: 32,
		});
		expect(await getClinicLogo(app.repos, context)).toEqual({
			contentType: "image/png",
			bytes,
			width: 64,
			height: 32,
			token: saved.token,
		});
		expect(await getClinicLogoToken(app.repos, context)).toBe(saved.token);
	});

	it("accepts JPEG and WebP too", async () => {
		await saveClinicLogo(app.repos, context, { bytes: jpegHeader(200, 100) });
		expect((await getClinicLogo(app.repos, context))?.contentType).toBe("image/jpeg");
		await saveClinicLogo(app.repos, context, { bytes: webpHeader(200, 100) });
		expect((await getClinicLogo(app.repos, context))?.contentType).toBe("image/webp");
	});

	it("replaces the logo and gives each upload a new token", async () => {
		const first = await saveClinicLogo(app.repos, context, { bytes: pngImage(8, 8) });
		const second = await saveClinicLogo(app.repos, context, { bytes: pngImage(9, 9) });

		expect(second.token).not.toBe(first.token);
		expect(await getClinicLogo(app.repos, context)).toMatchObject({
			width: 9,
			token: second.token,
		});
	});

	it("never reuses a token after removing and uploading again", async () => {
		const first = await saveClinicLogo(app.repos, context, { bytes: pngImage(8, 8) });
		await removeClinicLogo(app.repos, context);
		expect(await getClinicLogo(app.repos, context)).toBeNull();
		expect(await getClinicLogoToken(app.repos, context)).toBeNull();

		const again = await saveClinicLogo(app.repos, context, { bytes: pngImage(8, 8) });
		expect(again.token).not.toBe(first.token);
	});

	it("removing when there is no logo is not an error", async () => {
		await expect(removeClinicLogo(app.repos, context)).resolves.toBeUndefined();
	});

	it("refuses a text file, an SVG, an empty file and no file", async () => {
		for (const bytes of [textFile(), svgFile()]) {
			await expect(saveClinicLogo(app.repos, context, { bytes })).rejects.toThrow(
				LOGO_NOT_AN_IMAGE,
			);
		}
		await expect(
			saveClinicLogo(app.repos, context, { bytes: new Uint8Array() }),
		).rejects.toThrow("Escolha uma imagem.");
		for (const input of [{}, { bytes: "iVBORw0KGgo=" }, null]) {
			await expect(saveClinicLogo(app.repos, context, input)).rejects.toThrow();
		}
		expect(await getClinicLogo(app.repos, context)).toBeNull();
	});

	it("refuses more than 1 MB and keeps the logo it had", async () => {
		const kept = await saveClinicLogo(app.repos, context, { bytes: pngImage(8, 8) });
		const heavy = new Uint8Array(MAX_LOGO_BYTES + 1);
		heavy.set(pngImage(8, 8));

		await expect(saveClinicLogo(app.repos, context, { bytes: heavy })).rejects.toThrow(
			LOGO_TOO_HEAVY,
		);
		expect(await getClinicLogoToken(app.repos, context)).toBe(kept.token);
	});

	it("refuses a side above 2000 pixels", async () => {
		await expect(
			saveClinicLogo(app.repos, context, { bytes: jpegHeader(2001, 50) }),
		).rejects.toThrow("2000 pixels");
	});
});

describe("clinic logo, between clinics", () => {
	it("another clinic cannot read the logo", async () => {
		await saveClinicLogo(app.repos, context, { bytes: pngImage(64, 32) });

		expect(await getClinicLogo(app.repos, other)).toBeNull();
		expect(await getClinicLogoToken(app.repos, other)).toBeNull();
	});

	it("another clinic's upload does not replace it", async () => {
		const mine = await saveClinicLogo(app.repos, context, { bytes: pngImage(64, 32) });
		const theirs = await saveClinicLogo(app.repos, other, { bytes: pngImage(10, 10) });

		expect(await getClinicLogo(app.repos, context)).toMatchObject({
			width: 64,
			token: mine.token,
		});
		expect(await getClinicLogo(app.repos, other)).toMatchObject({
			width: 10,
			token: theirs.token,
		});
	});

	it("another clinic's removal does not delete it", async () => {
		const mine = await saveClinicLogo(app.repos, context, { bytes: pngImage(64, 32) });
		await saveClinicLogo(app.repos, other, { bytes: pngImage(10, 10) });
		await removeClinicLogo(app.repos, other);

		expect(await getClinicLogoToken(app.repos, context)).toBe(mine.token);
		expect(await getClinicLogo(app.repos, other)).toBeNull();
	});

	it("the table holds one logo per clinic", async () => {
		const logo = { ...(await savedLogo()), token: "f".repeat(64) };
		await expect(app.repos.clinicLogos.insert(context.clinic.id, logo)).rejects.toThrow(
			"A clínica já tem um logo.",
		);
	});

	async function savedLogo() {
		await saveClinicLogo(app.repos, context, { bytes: pngImage(8, 8) });
		const logo = await getClinicLogo(app.repos, context);
		if (!logo) throw new Error("the logo just saved was not found");
		return logo;
	}
});

describe("public logo address", () => {
	it("the current token finds the image, without a clinic or a session", async () => {
		const bytes = pngImage(64, 32);
		const { token } = await saveClinicLogo(app.repos, context, { bytes });
		expect(await findPublicLogo(app.repos, token)).toMatchObject({
			contentType: "image/png",
			bytes,
			token,
		});
	});

	it("a new upload or a removal ends the old address", async () => {
		const first = await saveClinicLogo(app.repos, context, { bytes: pngImage(8, 8) });
		const second = await saveClinicLogo(app.repos, context, { bytes: pngImage(9, 9) });
		expect(await findPublicLogo(app.repos, first.token)).toBeNull();
		expect(await findPublicLogo(app.repos, second.token)).toMatchObject({ width: 9 });
		await removeClinicLogo(app.repos, context);
		expect(await findPublicLogo(app.repos, second.token)).toBeNull();
	});

	it("each clinic's token finds only its own image", async () => {
		const mine = await saveClinicLogo(app.repos, context, { bytes: pngImage(64, 32) });
		const theirs = await saveClinicLogo(app.repos, other, { bytes: pngImage(10, 10) });
		expect(await findPublicLogo(app.repos, mine.token)).toMatchObject({ width: 64 });
		expect(await findPublicLogo(app.repos, theirs.token)).toMatchObject({ width: 10 });
	});

	it("anything but a well-formed current token finds nothing", async () => {
		const { token } = await saveClinicLogo(app.repos, context, {
			bytes: pngImage(8, 8),
		});
		for (const raw of [
			"",
			token.toUpperCase(),
			token.slice(1),
			`${token}0`,
			"0".repeat(64),
			"exemplo",
			null,
			undefined,
			42,
		]) {
			expect(await findPublicLogo(app.repos, raw)).toBeNull();
		}
	});
});
