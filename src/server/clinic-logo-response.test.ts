import { beforeEach, describe, expect, it } from "vitest";
import { saveClinicLogo } from "../core/use-cases/clinic-logo.ts";
import type { ClinicContext } from "../core/use-cases/context.ts";
import { pngImage } from "../test-support/images.ts";
import { createTestApp, type TestApp } from "../test-support/test-app.ts";
import { clinicLogoResponse } from "./clinic-logo-response.ts";

let app: TestApp;
let context: ClinicContext;
let version: string;
const image = pngImage(64, 32);

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	await app.seedClinic("outra", "user-2");
	version = (await saveClinicLogo(app.repos, context, { bytes: image })).version;
});

function ask(request: {
	userId: string | null;
	clinicSlug?: string;
	v?: string | null;
}) {
	return clinicLogoResponse(app.repos, {
		userId: request.userId,
		clinicSlug: request.clinicSlug ?? "exemplo",
		version: request.v === undefined ? version : request.v,
	});
}

async function expectNoImage(response: Response) {
	expect(response.status).toBe(404);
	expect(response.headers.get("Content-Type")).toBeNull();
	expect(response.headers.get("Cache-Control")).toBe("private, no-store");
	expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
	expect((await response.arrayBuffer()).byteLength).toBe(0);
}

describe("clinicLogoResponse", () => {
	it("gives a member the image, locked down", async () => {
		const response = await ask({ userId: "user-1" });

		expect(response.status).toBe(200);
		expect(new Uint8Array(await response.arrayBuffer())).toEqual(image);
		expect(Object.fromEntries(response.headers)).toMatchObject({
			"content-type": "image/png",
			"content-length": String(image.length),
			"content-disposition": "inline",
			"x-content-type-options": "nosniff",
			"content-security-policy": "default-src 'none'; sandbox",
			"cross-origin-resource-policy": "same-origin",
		});
	});

	it("lets the browser keep the current version, privately", async () => {
		const response = await ask({ userId: "user-1" });
		expect(response.headers.get("Cache-Control")).toBe(
			"private, max-age=31536000, immutable",
		);
	});

	it("asks to revalidate an address without the current version", async () => {
		for (const v of [null, "old-version"]) {
			const response = await ask({ userId: "user-1", v });
			expect(response.status).toBe(200);
			expect(response.headers.get("Cache-Control")).toBe("private, no-cache");
		}
	});

	it("answers 404 to who is not signed in", async () => {
		await expectNoImage(await ask({ userId: null }));
	});

	it("answers 404 to a member of another clinic", async () => {
		await expectNoImage(await ask({ userId: "user-2" }));
	});

	it("answers the same 404 for a clinic that does not exist or a bad slug", async () => {
		await expectNoImage(await ask({ userId: "user-1", clinicSlug: "nao-existe" }));
		await expectNoImage(await ask({ userId: "user-1", clinicSlug: "../exemplo" }));
	});

	it("answers 404 when the clinic has no logo", async () => {
		await expectNoImage(await ask({ userId: "user-2", clinicSlug: "outra" }));
	});
});
