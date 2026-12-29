import { type ClientRequest, request as httpRequest } from "node:http";
import type { Locator, Page, Request } from "@playwright/test";
import { expect, test } from "../support/fixtures.ts";
import { layoutProblems } from "../support/layout.ts";
import {
	logoClinicOf,
	ONE_MEGABYTE,
	paddedTo,
	pngFile,
	SVG_FILE,
	TEXT_FILE,
} from "../support/logo-files.ts";
import { brandArea } from "../support/screen.ts";
import { OTHER_STATE, SIGNED_OUT } from "../support/sessions.ts";
import { openSettings } from "../support/settings-screen.ts";
import { suiteBaseUrl } from "../support/suite-env.ts";
import type { Workshop } from "../support/workshops.ts";

/*
 * The clinic's logo. A clinic has a single logo, so every test first puts the
 * clinic in the state it needs (with or without logo) and the tests of one
 * repetition share one clinic of the pool (support/logo-files.ts).
 */

const NOT_AN_IMAGE =
	"O arquivo não é uma imagem PNG, JPEG ou WebP. Escolha outra imagem.";
const SOURCE_TOO_HEAVY = "O arquivo é grande demais: escolha uma imagem de até 15 MB.";
const TOO_HEAVY = "A imagem é grande demais: o limite é 1 MB.";
const TOO_WIDE = "A imagem é grande demais: o limite é 2000 pixels de lado.";
const TOO_LARGE_REQUEST = "Requisição grande demais.";
/** What the server reads at most: the logo's 1 MB plus 64 KB of form framing. */
const MAX_REQUEST_BYTES = ONE_MEGABYTE + 64 * 1024;

interface PickedFile {
	name: string;
	mimeType: string;
	buffer: Buffer;
}

const SMALL_PNG: PickedFile = {
	name: "logo.png",
	mimeType: "image/png",
	buffer: pngFile(300, 120),
};

/** A logo's public address: a 256-bit token in hex, nothing of the clinic. */
const PUBLIC_LOGO = /^\/api\/logos\/[0-9a-f]{64}$/;

/** The address of the logo the header shows now; fails without one. */
async function logoAddress(page: Page, clinic: Workshop): Promise<string> {
	const address = await currentLogoAddress(page, clinic);
	expect(address).toMatch(PUBLIC_LOGO);
	return address ?? "";
}

/** The same address with its last hex digit changed: a token that was never issued. */
function wrongToken(address: string): string {
	const last = address.at(-1) === "0" ? "1" : "0";
	return `${address.slice(0, -1)}${last}`;
}

function headerLogo(page: Page, clinic: Workshop): Locator {
	return brandArea(page).getByRole("img", { name: clinic.name, exact: true });
}

function isServerFunctionPost(request: Request): boolean {
	return request.method() === "POST" && request.url().includes("/_serverFn/");
}

/** Picks a file in the logo form, which shows it (or refuses it) and sends nothing. */
async function pick(page: Page, file: PickedFile): Promise<void> {
	await page.getByLabel("Arquivo do logo").setInputFiles(file);
}

const saveButton = (page: Page) => page.getByRole("button", { name: "Salvar logo" });

/** The picked image as the top of the app will show it. */
const previewOf = (page: Page) => page.getByRole("figure", { name: /^Prévia/ });

/** Uploads a file and waits for the header to show the new image; answers the request sent. */
async function upload(
	page: Page,
	clinic: Workshop,
	file: PickedFile,
): Promise<Request> {
	const before = await currentLogoAddress(page, clinic);
	const sent = page.waitForRequest(isServerFunctionPost);
	await pick(page, file);
	await saveButton(page).click();
	await expect(page.getByText("Logo salvo.").first()).toBeVisible();
	await expect(headerLogo(page, clinic)).not.toHaveAttribute("src", before ?? "");
	return sent;
}

/** The versioned address of the logo in the header, or null without logo. */
async function currentLogoAddress(
	page: Page,
	clinic: Workshop,
): Promise<string | null> {
	const logo = headerLogo(page, clinic);
	return (await logo.count()) === 0 ? null : logo.getAttribute("src");
}

async function removeLogoIfAny(page: Page): Promise<void> {
	const remove = page.getByRole("button", { name: "Remover", exact: true });
	if ((await remove.count()) === 0) return;
	await remove.click();
	await page.getByRole("dialog").getByRole("button", { name: "Remover" }).click();
	await expect(page.getByText("Nenhum logo cadastrado.")).toBeVisible();
}

/**
 * Sends a file straight to the upload server function, as a browser that
 * skipped the screen's own checks would; answers the status and the body.
 */
async function sendToServer(
	page: Page,
	uploadRequest: Request,
	clinic: Workshop,
	file: PickedFile,
): Promise<{ status: number; text: string }> {
	const headers = Object.entries(uploadRequest.headers()).filter(
		([name]) => name.startsWith("x-") || name === "accept",
	);
	return page.evaluate(
		async ({ url, headers, slug, name, mimeType, base64 }) => {
			const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
			const form = new FormData();
			form.set("clinicSlug", slug);
			form.set("file", new File([bytes], name, { type: mimeType }));
			const response = await fetch(url, { method: "POST", headers, body: form });
			return { status: response.status, text: await response.text() };
		},
		{
			url: uploadRequest.url(),
			headers: Object.fromEntries(headers),
			slug: clinic.slug,
			name: file.name,
			mimeType: file.mimeType,
			base64: file.buffer.toString("base64"),
		},
	);
}

interface RawAnswer {
	status: number;
	text: string;
}

/**
 * A POST written by hand, so the test decides what goes on the wire. `send`
 * writes the body (or none); the answer may arrive while it is still writing,
 * and the server closes the connection after refusing, so write errors that
 * come after the answer are not failures.
 */
function rawPost(
	path: string,
	headers: Record<string, string>,
	send: (sending: ClientRequest) => void,
): Promise<RawAnswer> {
	return new Promise((resolve, reject) => {
		const sending = httpRequest(`${suiteBaseUrl()}${path}`, {
			method: "POST",
			headers,
		});
		let answered = false;
		sending.on("response", (response) => {
			answered = true;
			const parts: Buffer[] = [];
			response.on("data", (part: Buffer) => parts.push(part));
			response.on("end", () =>
				resolve({
					status: response.statusCode ?? 0,
					text: Buffer.concat(parts).toString(),
				}),
			);
		});
		sending.on("error", (error) => {
			if (!answered) reject(error);
		});
		send(sending);
	});
}

/**
 * POSTs without declaring a length (chunked): exactly what the server accepts,
 * then one byte more, and nothing else, not even the end of the body. The byte
 * that passes the limit is the last on the wire, so when the server closes after refusing
 * there is nothing of ours unread, which would reset the connection, sometimes
 * before the client had read the 413.
 */
function postPastLimit(path: string): Promise<RawAnswer> {
	let request: ClientRequest | undefined;
	const answer = rawPost(path, {}, (sending) => {
		request = sending;
		sending.write(Buffer.alloc(MAX_REQUEST_BYTES, 0x61), () => sending.write("a"));
	});
	return answer.finally(() => request?.destroy());
}

/**
 * Declares a body of `size` bytes and sends only the headers: the server must
 * refuse by the declared length, before reading anything. (Sending the whole
 * body too races with the server closing the connection.)
 */
function postDeclaring(path: string, size: number): Promise<RawAnswer> {
	const headers = {
		"content-type": "application/octet-stream",
		"content-length": String(size),
	};
	return rawPost(path, headers, (sending) => sending.flushHeaders());
}

test.describe("clinic logo", () => {
	test("a square logo stays beside the name in the sidebar", async ({
		page,
	}, testInfo) => {
		const clinic = logoClinicOf(testInfo);
		await openSettings(page, clinic.slug);
		await upload(page, clinic, { ...SMALL_PNG, buffer: pngFile(200, 200) });
		const logo = await headerLogo(page, clinic).boundingBox();
		const name = await brandArea(page)
			.getByText(clinic.name, { exact: true })
			.boundingBox();
		if (!logo || !name) throw new Error("the logo and the name must be on screen");
		expect(Math.round(logo.width)).toBe(32);
		expect(name.x).toBeGreaterThan(logo.x + logo.width);
		expect(name.y).toBeLessThan(logo.y + logo.height);
	});

	test("a picked image is only a preview until it is saved, and can be given up @phone", async ({
		page,
	}, testInfo) => {
		const clinic = logoClinicOf(testInfo);
		await openSettings(page, clinic.slug);
		await upload(page, clinic, SMALL_PNG);
		// Without the notice, which the mouse resting on it would keep over the buttons.
		await page.reload();
		await expect(page.locator("body:not([aria-busy])")).toHaveCount(1);
		const kept = await logoAddress(page, clinic);
		const sent: string[] = [];
		page.on("request", (request) => {
			if (request.url().startsWith("http")) sent.push(request.url());
		});

		// Large: shrunk here, still without the server.
		await pick(page, { ...SMALL_PNG, buffer: pngFile(1600, 400, 0x40) });
		await expect(saveButton(page)).toBeFocused();
		await expect(saveButton(page)).toHaveAccessibleDescription(/ainda não foi salvo/);
		const image = previewOf(page).getByRole("img", { name: clinic.name });
		await expect(image).toHaveAttribute("src", /^data:image\//);
		// Drawn (the CSP let it) and as the header draws a logo: 32 px at most.
		const drawn = await image.evaluate((node: HTMLImageElement) => [
			node.naturalWidth,
			node.naturalHeight,
			node.getBoundingClientRect().height,
		]);
		expect(drawn.slice(0, 2)).toEqual([512, 128]);
		expect(drawn[2]).toBeLessThanOrEqual(32);
		await expect(previewOf(page)).toContainText(clinic.name);
		expect(await logoAddress(page, clinic)).toBe(kept);
		expect(await layoutProblems(page)).toEqual([]);

		await page.getByRole("button", { name: "Cancelar" }).click();
		await expect(previewOf(page)).toHaveCount(0);
		await expect(page.locator('img[src^="data:"]')).toHaveCount(0);
		await expect(page.getByRole("button", { name: "Trocar imagem" })).toBeFocused();
		expect(sent).toEqual([]);
		await page.reload();
		expect(await logoAddress(page, clinic)).toBe(kept);
	});

	test("saving closes the preview with the focus on the way to choose another @phone", async ({
		page,
	}, testInfo) => {
		const clinic = logoClinicOf(testInfo);
		await openSettings(page, clinic.slug);
		await pick(page, SMALL_PNG);
		await expect(saveButton(page)).toBeFocused();
		// The worst case, always: a frame that comes before React draws the new
		// buttons. Only a frame asked for inside another waits for the real one.
		await page.evaluate(() => {
			const real = window.requestAnimationFrame.bind(window);
			let inside = false;
			window.requestAnimationFrame = (callback) => {
				if (inside) return real(callback);
				inside = true;
				try {
					callback(performance.now());
				} finally {
					inside = false;
				}
				return 0;
			};
		});
		await page.keyboard.press("Enter");
		await expect(previewOf(page)).toHaveCount(0);
		await expect(page.getByRole("button", { name: "Trocar imagem" })).toBeFocused();
	});

	for (const [shape, width, height] of [
		["3:1", 480, 160],
		["very wide", 500, 25],
	] as const) {
		test(`the preview of a ${shape} image is as large as the logo it becomes @phone`, async ({
			page,
			isPhone,
		}, testInfo) => {
			const clinic = logoClinicOf(testInfo);
			const box = async (image: Locator) => {
				await expect(image).toBeVisible();
				const { width, height } = (await image.boundingBox()) ?? {
					width: 0,
					height: 0,
				};
				return [width, height].map((side) => Math.round(side * 10) / 10);
			};
			for (const screen of isPhone ? [320, 360, 390] : [1280]) {
				await page.setViewportSize({ width: screen, height: 800 });
				await openSettings(page, clinic.slug);
				const grey = 0x50 + (screen % 32);
				await pick(page, { ...SMALL_PNG, buffer: pngFile(width, height, grey) });
				const preview = await box(previewOf(page).getByRole("img"));
				const before = await currentLogoAddress(page, clinic);
				await saveButton(page).click();
				await expect(previewOf(page)).toHaveCount(0);
				await expect(headerLogo(page, clinic)).not.toHaveAttribute("src", before ?? "");
				expect(preview, `at ${screen}`).toEqual(await box(headerLogo(page, clinic)));
			}
		});
	}

	test("a PNG is stored as sent and shown in the settings and the header", async ({
		page,
	}, testInfo) => {
		const clinic = logoClinicOf(testInfo);
		await openSettings(page, clinic.slug);
		await removeLogoIfAny(page);
		await expect(headerLogo(page, clinic)).toHaveCount(0);
		await expect(brandArea(page)).toContainText(clinic.name);
		await expect(page.getByRole("button", { name: "Escolher imagem" })).toBeVisible();

		await upload(page, clinic, SMALL_PNG);
		await expect(headerLogo(page, clinic)).toBeVisible();
		await expect(
			page.getByRole("img", { name: `Logo de ${clinic.name}` }),
		).toBeVisible();
		await expect(page.getByRole("button", { name: "Trocar imagem" })).toBeVisible();
		const drawn = await headerLogo(page, clinic).evaluate((image: HTMLImageElement) => [
			image.naturalWidth,
			image.naturalHeight,
		]);
		expect(drawn).toEqual([300, 120]);

		const served = await page.request.get(await logoAddress(page, clinic));
		expect(served.status()).toBe(200);
		expect(served.headers()["content-type"]).toBe("image/png");
		expect(served.headers()["x-content-type-options"]).toBe("nosniff");
		expect(served.headers()["content-security-policy"]).toBe(
			"default-src 'none'; sandbox",
		);
		expect(served.headers()["cache-control"]).toBe(
			"private, max-age=31536000, immutable",
		);
		expect((await served.body()).equals(SMALL_PNG.buffer)).toBe(true);

		// On every screen of the clinic, not only in the settings.
		await page.goto(`/${clinic.slug}`);
		await expect(headerLogo(page, clinic)).toBeVisible();
	});

	test("another upload replaces the logo; the content decides the type, not the name", async ({
		page,
	}, testInfo) => {
		const clinic = logoClinicOf(testInfo);
		await openSettings(page, clinic.slug);
		await upload(page, clinic, SMALL_PNG);

		const renamed = {
			name: "logo.jpg",
			mimeType: "image/jpeg",
			buffer: pngFile(64, 32, 0x30),
		};
		await upload(page, clinic, renamed);
		const served = await page.request.get(await logoAddress(page, clinic));
		expect(served.headers()["content-type"]).toBe("image/png");
		expect((await served.body()).equals(renamed.buffer)).toBe(true);
	});

	test("the screen refuses what is not an image, without sending it", async ({
		page,
	}, testInfo) => {
		const clinic = logoClinicOf(testInfo);
		await openSettings(page, clinic.slug);
		await upload(page, clinic, SMALL_PNG);
		const kept = await currentLogoAddress(page, clinic);
		let posted = 0;
		page.on("request", (request) => {
			if (isServerFunctionPost(request)) posted += 1;
		});

		const refused: [PickedFile, string][] = [
			[{ name: "logo.png", mimeType: "image/png", buffer: TEXT_FILE }, NOT_AN_IMAGE],
			[{ name: "logo.svg", mimeType: "image/svg+xml", buffer: SVG_FILE }, NOT_AN_IMAGE],
			[{ name: "logo.png", mimeType: "image/png", buffer: SVG_FILE }, NOT_AN_IMAGE],
			// The header of a PNG and nothing after it: there is nothing to draw.
			[
				{
					name: "cortado.png",
					mimeType: "image/png",
					buffer: SMALL_PNG.buffer.subarray(0, 40),
				},
				NOT_AN_IMAGE,
			],
			[
				{
					name: "enorme.png",
					mimeType: "image/png",
					buffer: paddedTo(SMALL_PNG.buffer, 15 * ONE_MEGABYTE + 1),
				},
				SOURCE_TOO_HEAVY,
			],
		];
		for (const [file, message] of refused) {
			await pick(page, file);
			await expect(page.getByRole("alert")).toHaveText(message);
			await expect(previewOf(page)).toHaveCount(0);
			// A good file clears the message, so the next refusal is a new one.
			await upload(page, clinic, { ...SMALL_PNG, buffer: pngFile(300, 120, posted) });
		}
		// Only the good files went to the server: one request each.
		expect(posted).toBe(refused.length);
		expect(await currentLogoAddress(page, clinic)).not.toBe(kept);
	});

	test("the server refuses the same files on its own", async ({
		page,
		expectProblem,
	}, testInfo) => {
		const clinic = logoClinicOf(testInfo);
		await openSettings(page, clinic.slug);
		const uploadRequest = await upload(page, clinic, SMALL_PNG);
		const address = await logoAddress(page, clinic);
		const kept = await page.request.get(address);
		const send = (name: string, mimeType: string, buffer: Buffer) =>
			sendToServer(page, uploadRequest, clinic, { name, mimeType, buffer });

		expect((await send("logo.png", "image/png", TEXT_FILE)).text).toContain(
			NOT_AN_IMAGE,
		);
		expect((await send("logo.svg", "image/svg+xml", SVG_FILE)).text).toContain(
			NOT_AN_IMAGE,
		);
		expect((await send("largo.png", "image/png", pngFile(2001, 40))).text).toContain(
			TOO_WIDE,
		);
		const heavy = paddedTo(SMALL_PNG.buffer, ONE_MEGABYTE + 1024);
		expect((await send("pesado.png", "image/png", heavy)).text).toContain(TOO_HEAVY);

		// Larger than any request the app reads: refused by its declared size.
		expectProblem(/^HTTP 413: POST .*\/_serverFn\//);
		const oversized = paddedTo(SMALL_PNG.buffer, MAX_REQUEST_BYTES + 1);
		const answer = await send("enorme.png", "image/png", oversized);
		expect(answer).toEqual({ status: 413, text: TOO_LARGE_REQUEST });

		// Refused files changed nothing: the same address, the same image.
		await page.reload();
		expect(await logoAddress(page, clinic)).toBe(address);
		const after = await page.request.get(address);
		expect((await after.body()).equals(await kept.body())).toBe(true);
	});

	test("removing asks first and brings the clinic's name back", async ({
		page,
	}, testInfo) => {
		const clinic = logoClinicOf(testInfo);
		await openSettings(page, clinic.slug);
		await upload(page, clinic, SMALL_PNG);
		const address = await logoAddress(page, clinic);

		await page.getByRole("button", { name: "Remover", exact: true }).click();
		const dialog = page.getByRole("dialog");
		await expect(
			dialog.getByRole("heading", { name: "Remover o logo?" }),
		).toBeVisible();
		await dialog.getByRole("button", { name: "Cancelar" }).click();
		await expect(headerLogo(page, clinic)).toBeVisible();

		await page.getByRole("button", { name: "Remover", exact: true }).click();
		await dialog.getByRole("button", { name: "Remover" }).click();
		await expect(page.getByText("Logo removido.").first()).toBeVisible();
		await expect(page.getByText("Nenhum logo cadastrado.")).toBeVisible();
		await expect(headerLogo(page, clinic)).toHaveCount(0);
		await expect(brandArea(page)).toContainText(clinic.name);
		// The address of the removed image no longer works.
		expect((await page.request.get(address)).status()).toBe(404);
	});

	test("the current image is public at its token address; a slug or wrong token is refused, and a new upload ends the old address", async ({
		page,
		openBrowser,
	}, testInfo) => {
		const clinic = logoClinicOf(testInfo);
		await openSettings(page, clinic.slug);
		await upload(page, clinic, SMALL_PNG);
		const address = await logoAddress(page, clinic);
		expect(address).not.toContain(clinic.slug);

		// Public branding: no session needed (the login shows it), any clinic's user too.
		for (const storageState of [OTHER_STATE, SIGNED_OUT]) {
			const stranger = await openBrowser({ storageState });
			const answer = await stranger.request.get(address);
			expect(answer.status()).toBe(200);
			expect((await answer.body()).equals(SMALL_PNG.buffer)).toBe(true);
			// Nothing else answers: a wrong token, the clinic's slug...
			for (const path of [wrongToken(address), `/api/logos/${clinic.slug}`]) {
				const refused = await stranger.request.get(path, { maxRedirects: 0 });
				expect(refused.status(), path).toBe(404);
				expect((await refused.body()).length, path).toBe(0);
			}
			// ...nor the address by slug of before: no image there any more (the
			// app's own answer for an unknown screen: the login or "not found").
			const before = await stranger.request.get(`/api/clinics/${clinic.slug}/logo`, {
				maxRedirects: 0,
			});
			expect(before.status()).not.toBe(200);
			expect(before.headers()["content-type"] ?? "").not.toMatch(/^image\//);
		}

		await upload(page, clinic, { ...SMALL_PNG, buffer: pngFile(300, 120, 0x22) });
		const next = await logoAddress(page, clinic);
		expect(next).not.toBe(address);
		expect((await page.request.get(address)).status()).toBe(404);
		expect((await page.request.get(next)).status()).toBe(200);
	});
});

test.describe("request size limit", () => {
	test("a body declared above the limit is refused with 413, unread", async () => {
		const answer = await postDeclaring("/api/health", MAX_REQUEST_BYTES + 1);
		expect(answer).toEqual({ status: 413, text: TOO_LARGE_REQUEST });
	});

	test("a body streamed in chunks is cut with 413 once it passes the limit", async () => {
		const answer = await postPastLimit("/api/health");
		expect(answer).toEqual({ status: 413, text: TOO_LARGE_REQUEST });
	});

	test("a body at the limit goes through to the app", async ({ request }) => {
		const answer = await request.post("/api/health", {
			data: Buffer.alloc(MAX_REQUEST_BYTES, 0x61),
			headers: { "content-type": "application/octet-stream" },
		});
		expect(answer.status()).not.toBe(413);
	});
});
