import type { Page } from "@playwright/test";
import { APP_ICON_VERSION } from "../../src/lib/app-icons.ts";
import { CLINIC } from "../model/dataset.ts";
import { MAIN_USER } from "../support/accounts.ts";
import { expect, signIn, signOut, test } from "../support/fixtures.ts";
import { accountMenu, clinicPath, openScreen } from "../support/screen.ts";
import { SIGNED_OUT } from "../support/sessions.ts";

/*
 * The installable app (PWA): the manifest and its icons, the service worker of
 * the production build, the offline page, what the cache may hold (only
 * versioned static files, never a screen or an answer with data) and the
 * invitation to install; and what keeps a clinic's data off the device
 * (`no-store`, `Clear-Site-Data` on sign-out, no clinic screen after "back").
 * Read-only, on "exemplo". The suite blocks service workers; this spec allows them.
 */

test.use({ serviceWorkers: "allow" });

const HOME = clinicPath(CLINIC.slug);
/** The title of the home; on a phone, for screen readers only. */
const HOME_HEADING = "Início";
const APPOINTMENTS = clinicPath(CLINIC.slug, "/atendimentos");
const ACCOUNT = clinicPath(CLINIC.slug, "/conta");
const IPHONE_SAFARI =
	"Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const IOS_STEPS = /Compartilhar e depois em Adicionar à Tela de Início/;

/** Public files the worker may cache, besides the hashed `/assets/` of the build. */
const PUBLIC_CACHED =
	/^\/(icons\/[\w.-]+\.(png|svg)\?v=[\w-]+|manifest\.webmanifest|offline\.(html|js))$/;

interface ManifestIcon {
	src: string;
	sizes: string;
	type: string;
	purpose?: string;
}

/** Waits until the service worker is active and controls the page. */
async function waitForServiceWorker(page: Page): Promise<string> {
	return page.evaluate(async () => {
		const registration = await navigator.serviceWorker.ready;
		if (!navigator.serviceWorker.controller) {
			await new Promise((controlled) =>
				navigator.serviceWorker.addEventListener("controllerchange", controlled, {
					once: true,
				}),
			);
		}
		return registration.active?.scriptURL ?? "";
	});
}

/** Every request kept in the page's caches, by cache name, as paths. */
function cachedPaths(page: Page): Promise<Record<string, string[]>> {
	return page.evaluate(async () => {
		const found: Record<string, string[]> = {};
		for (const name of await caches.keys()) {
			const requests = await (await caches.open(name)).keys();
			found[name] = requests.map((request) => {
				const url = new URL(request.url);
				return url.pathname + url.search;
			});
		}
		return found;
	});
}

/** Navigates like the address bar would, without waiting for the app to start. */
async function navigateTo(page: Page, path: string): Promise<void> {
	await page.evaluate((target) => window.location.assign(target), path);
}

test("the manifest is linked and served, and its icons resolve", async ({ page }) => {
	await openScreen(page, HOME, HOME_HEADING);
	const href = await page.locator('link[rel="manifest"]').getAttribute("href");
	expect(href).toBe("/manifest.webmanifest");

	const response = await page.request.get(href ?? "");
	expect(response.headers()["content-type"]).toContain("application/manifest+json");
	const text = await response.text();
	// Static and shared by every clinic: nothing of a clinic in it.
	expect(text).not.toContain(CLINIC.slug);
	const manifest = JSON.parse(text);
	expect(manifest).toMatchObject({
		name: "GCOP",
		short_name: "GCOP",
		lang: "pt-BR",
		start_url: "/",
		scope: "/",
		display: "standalone",
		theme_color: "#ffffff",
		background_color: "#ffffff",
	});

	const icons: ManifestIcon[] = manifest.icons;
	expect(icons.map((icon) => icon.sizes)).toEqual(
		expect.arrayContaining(["192x192", "512x512"]),
	);
	expect(icons.some((icon) => icon.purpose === "maskable")).toBe(true);
	for (const icon of icons) {
		const image = await page.request.get(icon.src);
		expect(image.status(), icon.src).toBe(200);
		expect(image.headers()["content-type"], icon.src).toBe(icon.type);
	}
	expect(icons.every((icon) => icon.src.endsWith(`?v=${APP_ICON_VERSION}`))).toBe(true);
	for (const file of ["apple-touch-icon.png", "favicon-32.png", "icon.svg"]) {
		const href = `/icons/${file}?v=${APP_ICON_VERSION}`;
		await expect(page.locator(`head link[href="${href}"]`)).toHaveCount(1);
		expect((await page.request.get(href)).status(), href).toBe(200);
	}
});

test("files that keep their address between deploys are never kept by a CDN", async ({
	page,
}) => {
	for (const path of [
		"/sw.js",
		"/manifest.webmanifest",
		"/offline.html",
		"/offline.js",
	]) {
		const answer = await page.request.get(path);
		expect(answer.status(), path).toBe(200);
		expect(answer.headers()["cache-control"], path).toBe("no-cache");
	}
});

test("the service worker registers and caches only versioned static files", async ({
	page,
}) => {
	await openScreen(page, HOME, HOME_HEADING);
	expect(await waitForServiceWorker(page)).toMatch(/\/sw\.js$/);

	// Screens that load data through server functions, now under the worker.
	await openScreen(page, APPOINTMENTS, "Atendimentos");
	await openScreen(page, ACCOUNT, "Minha conta");

	const caches = await cachedPaths(page);
	const names = Object.keys(caches);
	expect(names).toHaveLength(1);
	expect(names[0]).toMatch(/^gcop-static-[0-9a-f]+$/);
	const paths = caches[names[0]];
	expect(paths).toEqual(
		expect.arrayContaining(["/offline.html", "/offline.js", "/manifest.webmanifest"]),
	);
	expect(paths.some((path) => path.startsWith("/assets/"))).toBe(true);
	for (const path of paths) {
		expect(path, "only build assets and public static files").toMatch(
			new RegExp(`^/assets/[\\w.-]+\\.(js|css|woff2?)$|${PUBLIC_CACHED.source}`),
		);
		expect(path).not.toContain("_serverFn");
		expect(path).not.toContain("/api/");
		expect(path).not.toContain(CLINIC.slug);
	}
});

test("without connection a page shows the offline notice, and it retries @phone", async ({
	page,
	context,
	expectProblem,
}) => {
	// The worker's own attempt to reach the server, answered by the offline page.
	expectProblem(/request failed: GET .*\/atendimentos net::ERR_INTERNET_DISCONNECTED/);
	// The button by itself: no page is told that the connection is back.
	await page.addInitScript(() =>
		window.addEventListener("online", (event) => event.stopImmediatePropagation()),
	);
	await openScreen(page, HOME, HOME_HEADING);
	await waitForServiceWorker(page);

	await context.setOffline(true);
	await navigateTo(page, APPOINTMENTS);
	await expect(page.getByRole("heading", { name: "Sem conexão" })).toBeVisible();
	const retry = page.getByRole("button", { name: "Tentar de novo" });
	await expect(retry).toBeVisible();

	await context.setOffline(false);
	await retry.click();
	await expect(
		page.getByRole("heading", { name: "Atendimentos" }).first(),
	).toBeVisible();
});

test("the offline notice opens the page by itself when the connection is back @phone", async ({
	page,
	context,
	expectProblem,
}) => {
	expectProblem(/request failed: GET .*\/atendimentos net::ERR_INTERNET_DISCONNECTED/);
	await openScreen(page, HOME, HOME_HEADING);
	await waitForServiceWorker(page);
	await context.setOffline(true);
	await navigateTo(page, APPOINTMENTS);
	await expect(page.getByRole("heading", { name: "Sem conexão" })).toBeVisible();

	await context.setOffline(false);
	await expect(
		page.getByRole("heading", { name: "Atendimentos" }).first(),
	).toBeVisible();
});

test("after 'Sair' the offline notice still has its image, and only the listed address of it", async ({
	openBrowser,
	expectProblem,
}) => {
	expectProblem(/request failed: GET .*ERR_INTERNET_DISCONNECTED/);
	expectProblem(
		/console error: Failed to load resource: net::ERR_INTERNET_DISCONNECTED/,
	);
	const page = await openBrowser({ storageState: SIGNED_OUT });
	await signIn(page, MAIN_USER);
	await waitForServiceWorker(page);
	// Empties the browser's HTTP cache: the worker's own is what is left.
	await signOut(page);
	await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();

	await page.context().setOffline(true);
	await navigateTo(page, APPOINTMENTS);
	await expect(page.getByRole("heading", { name: "Sem conexão" })).toBeVisible();
	const image = page.locator("main img");
	await expect
		.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
		.toBeGreaterThan(0);

	const answers = (path: string) =>
		page.evaluate(
			(target) =>
				fetch(target).then(
					() => true,
					() => false,
				),
			path,
		);
	expect(await answers(`/icons/icon.svg?v=${APP_ICON_VERSION}`)).toBe(true);
	for (const other of ["/icons/icon.svg", "/icons/icon.svg?v=outra", "/offline.js?a=1"])
		expect(await answers(other), other).toBe(false);
});

test("moving between screens without connection keeps the menu and retries when back online @phone-only", async ({
	page,
	context,
	expectProblem,
}) => {
	// The screen's server call that could not leave the device, and the
	// router's report of it.
	expectProblem(
		/request failed: (GET|POST) .*\/_serverFn\/.* net::ERR_INTERNET_DISCONNECTED/,
	);
	expectProblem(/console error: TypeError: Failed to fetch/);
	await openScreen(page, APPOINTMENTS, "Atendimentos");
	// The screens' code comes from the worker's cache.
	await waitForServiceWorker(page);
	const menu = page.getByRole("navigation", { name: "Navegação principal" });

	await context.setOffline(true);
	await menu.getByRole("link", { name: "Pacientes" }).click();
	await expect(page.getByRole("heading", { name: "Sem conexão" })).toBeVisible();
	await expect(menu.getByRole("link", { name: "Atendimentos" })).toBeVisible();
	await expect(accountMenu(page)).toBeVisible();

	// Back online, the screen loads by itself.
	await context.setOffline(false);
	await expect(page.getByRole("heading", { name: "Pacientes" }).first()).toBeVisible();
	await expect(page.getByRole("heading", { name: "Sem conexão" })).toHaveCount(0);
});

test("pages, server functions and the API are never stored", async ({ page }) => {
	const serverCall = page.waitForResponse((response) =>
		response.url().includes("/_serverFn/"),
	);
	await openScreen(page, HOME, HOME_HEADING);
	// A move inside the app: the screen's data comes from a server function.
	await page
		.getByRole("navigation", { name: "Navegação principal" })
		.getByRole("link", { name: "Atendimentos" })
		.click();
	await expect(
		page.getByRole("heading", { name: "Atendimentos" }).first(),
	).toBeVisible();
	expect((await serverCall).headers()["cache-control"]).toBe("no-store");

	for (const path of [HOME, APPOINTMENTS, "/login", "/api/auth/ok"]) {
		const response = await page.request.get(path);
		expect(response.headers()["cache-control"], path).toBe("no-store");
	}
});

test("after 'Sair', the cache is emptied and 'back' shows no clinic screen @phone", async ({
	openBrowser,
}) => {
	// A session of its own: the shared ones are never signed out.
	const page = await openBrowser({ storageState: SIGNED_OUT });
	await signIn(page, MAIN_USER);
	await waitForServiceWorker(page);
	await openScreen(page, APPOINTMENTS, "Atendimentos");

	const signedOut = page.waitForResponse((response) =>
		response.url().endsWith("/api/auth/sign-out"),
	);
	await signOut(page);
	// `allHeaders`: `headers()` leaves out the ones the browser acts on itself.
	expect((await (await signedOut).allHeaders())["clear-site-data"]).toBe('"cache"');
	await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();

	await page.goBack();
	await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
	await expect(page.getByRole("heading", { name: "Atendimentos" })).toHaveCount(0);
	await expect(
		page.getByRole("navigation", { name: "Navegação principal" }),
	).toHaveCount(0);
	// The login names the clinic signed out of (its public branding, by the
	// "last clinic" cookie): that is all of the clinic it shows.
	await expect(page.getByRole("heading", { level: 1 })).toHaveText(CLINIC.name);

	// The app's static files stay: they hold nothing of the clinic.
	const caches = await cachedPaths(page);
	expect(Object.keys(caches)).toHaveLength(1);
});

test.describe("invitation to install", () => {
	test("Chromium: 'Instalar app' in 'Mais' opens the browser's prompt once @phone-only", async ({
		page,
	}) => {
		await openScreen(page, HOME, HOME_HEADING);
		// Stands in for the browser's own event, which a test cannot make it fire.
		await page.evaluate(() => {
			const offered = new Event("beforeinstallprompt", { cancelable: true });
			Object.assign(offered, {
				prompt: async () => {
					document.body.dataset.installPrompted = "yes";
				},
				userChoice: Promise.resolve({ outcome: "dismissed" }),
			});
			window.dispatchEvent(offered);
		});

		const bar = page.getByRole("navigation", { name: "Navegação principal" });
		await bar.getByRole("button", { name: /^Mais/ }).click();
		const sheet = page.getByRole("dialog", { name: "Mais" });
		await sheet.getByRole("button", { name: "Instalar app" }).click();
		await expect(page.locator("body")).toHaveAttribute("data-install-prompted", "yes");
		await expect(sheet.getByRole("button", { name: "Instalar app" })).toHaveCount(0);
	});

	test("iPhone: 'Minha conta' explains the steps in Safari's share menu @phone-only", async ({
		openBrowser,
	}) => {
		const iphone = await openBrowser({
			userAgent: IPHONE_SAFARI,
			viewport: { width: 390, height: 844 },
			isMobile: true,
			hasTouch: true,
		});
		await openScreen(iphone, ACCOUNT, "Minha conta");
		const section = iphone.getByRole("region", { name: "Instalar app" });
		await expect(section).toContainText(IOS_STEPS);

		await iphone
			.getByRole("navigation", { name: "Navegação principal" })
			.getByRole("button", {
				name: /^Mais/,
			})
			.click();
		await expect(iphone.getByRole("dialog", { name: "Mais" })).toContainText(IOS_STEPS);
	});

	test("the 'Mais' sheet with the steps fits a small phone, upright and on its side @phone-only", async ({
		openBrowser,
	}) => {
		for (const viewport of [
			{ width: 375, height: 548 },
			{ width: 844, height: 390 },
		]) {
			const iphone = await openBrowser({
				userAgent: IPHONE_SAFARI,
				viewport,
				isMobile: true,
				hasTouch: true,
			});
			await openScreen(iphone, APPOINTMENTS, "Atendimentos");
			await iphone
				.getByRole("navigation", { name: "Navegação principal" })
				.getByRole("button", { name: /^Mais/ })
				.click();
			const sheet = iphone.getByRole("dialog", { name: "Mais" });
			await expect(sheet).toContainText(IOS_STEPS);
			await expect(sheet.getByRole("heading", { name: "Mais" })).toBeInViewport();
			// The sheet scrolls: its last line, the end of the steps, can be reached.
			const lastStep = sheet.getByText(IOS_STEPS);
			await lastStep.scrollIntoViewIfNeeded();
			await expect(lastStep).toBeInViewport();
		}
	});

	test("already installed: no invitation @phone-only", async ({ openBrowser }) => {
		const iphone = await openBrowser({
			userAgent: IPHONE_SAFARI,
			viewport: { width: 390, height: 844 },
			isMobile: true,
			hasTouch: true,
		});
		// What Safari answers inside an app opened from the home screen.
		await iphone.context().addInitScript(() => {
			Object.defineProperty(Navigator.prototype, "standalone", { get: () => true });
		});
		await openScreen(iphone, ACCOUNT, "Minha conta");
		await expect(iphone.getByRole("heading", { name: "Alterar senha" })).toBeVisible();
		await expect(iphone.getByRole("region", { name: "Instalar app" })).toHaveCount(0);
	});
});
