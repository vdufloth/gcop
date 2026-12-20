import { beforeEach, describe, expect, it } from "vitest";
import { removeClinicLogo, saveClinicLogo } from "../core/use-cases/clinic-logo.ts";
import type { ClinicContext } from "../core/use-cases/context.ts";
import { pngImage } from "../test-support/images.ts";
import { createTestApp, type TestApp } from "../test-support/test-app.ts";
import { publicLogoResponse } from "./public-logo-response.ts";

let app: TestApp;
let context: ClinicContext;
let token: string;
const image = pngImage(64, 32);

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	token = (await saveClinicLogo(app.repos, context, { bytes: image })).token;
});

async function expectNoImage(response: Response) {
	expect(response.status).toBe(404);
	expect(response.headers.get("Content-Type")).toBeNull();
	expect(response.headers.get("Cache-Control")).toBe("no-store");
	expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
	expect((await response.arrayBuffer()).byteLength).toBe(0);
}

describe("publicLogoResponse", () => {
	it("serves the image for its current token, locked down and kept for good", async () => {
		const response = await publicLogoResponse(app.repos, token);
		expect(response.status).toBe(200);
		expect(response.headers.get("Content-Type")).toBe("image/png");
		expect(response.headers.get("Content-Length")).toBe(String(image.length));
		expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
		expect(response.headers.get("Content-Security-Policy")).toBe(
			"default-src 'none'; sandbox",
		);
		expect(response.headers.get("Cache-Control")).toBe(
			"private, max-age=31536000, immutable",
		);
		expect(new Uint8Array(await response.arrayBuffer())).toEqual(image);
	});

	it("answers 404 for a malformed, a wrong or a slug-shaped token", async () => {
		for (const raw of ["", "exemplo", token.slice(2), "0".repeat(64), `${token}/x`]) {
			await expectNoImage(await publicLogoResponse(app.repos, raw));
		}
	});

	it("an old token stops working after a new upload, and every token after removal", async () => {
		const next = (await saveClinicLogo(app.repos, context, { bytes: pngImage(9, 9) }))
			.token;
		await expectNoImage(await publicLogoResponse(app.repos, token));
		expect((await publicLogoResponse(app.repos, next)).status).toBe(200);
		await removeClinicLogo(app.repos, context);
		await expectNoImage(await publicLogoResponse(app.repos, next));
	});
});
