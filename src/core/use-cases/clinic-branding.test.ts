import { beforeEach, describe, expect, it } from "vitest";
import { pngImage } from "../../test-support/images.ts";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import { loginBranding } from "./clinic-branding.ts";
import { saveClinicLogo } from "./clinic-logo.ts";
import { updateClinicSettings } from "./clinic-settings.ts";

let app: TestApp;

beforeEach(() => {
	app = createTestApp();
});

describe("loginBranding", () => {
	it("shows the clinic of the page asked for: name, theme and logo", async () => {
		const context = await app.seedClinic("exemplo", "user-1");
		await updateClinicSettings(app.repos, context, {
			name: "Clínica Exemplo",
			taxRateBps: 600,
			followUpAlertDays: 15,
			theme: "menta",
			transferDueDay: 10,
		});
		const { token } = await saveClinicLogo(app.repos, context, {
			bytes: pngImage(8, 8),
		});
		expect(
			await loginBranding(app.repos, { redirect: "/exemplo/resumo?year=2027" }),
		).toEqual({ name: "Clínica Exemplo", theme: "menta", logoToken: token });
	});

	it("without a logo, says so; the default theme for a new clinic", async () => {
		await app.seedClinic("exemplo", "user-1");
		expect(await loginBranding(app.repos, { lastClinic: "exemplo" })).toEqual({
			name: "Clínica exemplo",
			theme: "lavanda",
			logoToken: null,
		});
	});

	it("prefers the page asked for to the last clinic, and falls back to it", async () => {
		await app.seedClinic("exemplo", "user-1");
		await app.seedClinic("outra", "user-2");
		const both = { redirect: "/outra/atendimentos", lastClinic: "exemplo" };
		expect((await loginBranding(app.repos, both))?.name).toBe("Clínica outra");
		const unknownPage = { redirect: "/nao-existe/atendimentos", lastClinic: "exemplo" };
		expect((await loginBranding(app.repos, unknownPage))?.name).toBe("Clínica exemplo");
	});

	it("is null for no clinic, an unknown one or anything malformed", async () => {
		await app.seedClinic("exemplo", "user-1");
		for (const input of [
			undefined,
			{},
			{ redirect: "/nao-existe" },
			{ lastClinic: "nao-existe" },
			{ redirect: "//evil.com/exemplo", lastClinic: "../exemplo" },
			{ redirect: 3, lastClinic: { slug: "exemplo" } },
			{ lastClinic: "api" },
		]) {
			expect(await loginBranding(app.repos, input)).toBeNull();
		}
	});
});
