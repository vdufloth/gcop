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
	getClinicLogo,
	getClinicLogoVersion,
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

		expect(saved).toEqual({ version: expect.any(String), width: 64, height: 32 });
		expect(await getClinicLogo(app.repos, context)).toEqual({
			contentType: "image/png",
			bytes,
			width: 64,
			height: 32,
			version: saved.version,
		});
		expect(await getClinicLogoVersion(app.repos, context)).toBe(saved.version);
	});

	it("accepts JPEG and WebP too", async () => {
		await saveClinicLogo(app.repos, context, { bytes: jpegHeader(200, 100) });
		expect((await getClinicLogo(app.repos, context))?.contentType).toBe("image/jpeg");
		await saveClinicLogo(app.repos, context, { bytes: webpHeader(200, 100) });
		expect((await getClinicLogo(app.repos, context))?.contentType).toBe("image/webp");
	});

	it("replaces the logo and gives each upload a new version", async () => {
		const first = await saveClinicLogo(app.repos, context, { bytes: pngImage(8, 8) });
		const second = await saveClinicLogo(app.repos, context, { bytes: pngImage(9, 9) });

		expect(second.version).not.toBe(first.version);
		expect(await getClinicLogo(app.repos, context)).toMatchObject({
			width: 9,
			version: second.version,
		});
	});

	it("never reuses a version after removing and uploading again", async () => {
		const first = await saveClinicLogo(app.repos, context, { bytes: pngImage(8, 8) });
		await removeClinicLogo(app.repos, context);
		expect(await getClinicLogo(app.repos, context)).toBeNull();
		expect(await getClinicLogoVersion(app.repos, context)).toBeNull();

		const again = await saveClinicLogo(app.repos, context, { bytes: pngImage(8, 8) });
		expect(again.version).not.toBe(first.version);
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
		expect(await getClinicLogoVersion(app.repos, context)).toBe(kept.version);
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
		expect(await getClinicLogoVersion(app.repos, other)).toBeNull();
	});

	it("another clinic's upload does not replace it", async () => {
		const mine = await saveClinicLogo(app.repos, context, { bytes: pngImage(64, 32) });
		const theirs = await saveClinicLogo(app.repos, other, { bytes: pngImage(10, 10) });

		expect(await getClinicLogo(app.repos, context)).toMatchObject({
			width: 64,
			version: mine.version,
		});
		expect(await getClinicLogo(app.repos, other)).toMatchObject({
			width: 10,
			version: theirs.version,
		});
	});

	it("another clinic's removal does not delete it", async () => {
		const mine = await saveClinicLogo(app.repos, context, { bytes: pngImage(64, 32) });
		await saveClinicLogo(app.repos, other, { bytes: pngImage(10, 10) });
		await removeClinicLogo(app.repos, other);

		expect(await getClinicLogoVersion(app.repos, context)).toBe(mine.version);
		expect(await getClinicLogo(app.repos, other)).toBeNull();
	});

	it("the table holds one logo per clinic", async () => {
		const logo = { ...(await savedLogo()), version: "another" };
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
