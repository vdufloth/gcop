import { join } from "node:path";
import { defineConfig } from "@playwright/test";
import { MAIN_STATE } from "./support/sessions.ts";
import { READY_LINE, suiteBaseUrl, suitePort } from "./support/suite-env.ts";

const onCi = Boolean(process.env.CI);
/**
 * Results and report of a run on another port (E2E_PORT) go to folders of
 * their own, so two runs at once do not erase each other's files.
 */
const runSuffix = process.env.E2E_PORT ? `-${suitePort()}` : "";

/*
 * The browser suite. `webServer` starts the production build over a fresh
 * temporary database with invented data and a pinned clock (server/launch.ts);
 * the "setup" project signs each user in once and the others reuse the session.
 * Chromium only: the few specs that also run on WebKit have a configuration of
 * their own (playwright.webkit.config.ts).
 */
export default defineConfig({
	testDir: "./specs",
	outputDir: `./test-results${runSuffix}`,
	// Ready for `expect(page).toHaveScreenshot()`; no spec uses it while the theme is changing.
	snapshotPathTemplate:
		"{testDir}/__screenshots__/{projectName}/{testFilePath}/{arg}{ext}",
	fullyParallel: false,
	forbidOnly: onCi,
	retries: onCi ? 1 : 0,
	workers: onCi ? 2 : undefined,
	timeout: 30_000,
	expect: { timeout: 7_000, toHaveScreenshot: { maxDiffPixelRatio: 0.01 } },
	reporter: [
		[onCi ? "github" : "list"],
		[
			"html",
			{
				open: "never",
				outputFolder: join(import.meta.dirname, `playwright-report${runSuffix}`),
			},
		],
	],
	use: {
		baseURL: suiteBaseUrl(),
		locale: "pt-BR",
		timezoneId: "America/Sao_Paulo",
		trace: "retain-on-failure",
		// The app's service worker stays out of the specs: Playwright's request
		// interception (`page.route`) does not see what a worker answers.
		// `pwa.spec.ts` turns it on for itself.
		serviceWorkers: "block",
		screenshot: "only-on-failure",
	},
	projects: [
		{ name: "setup", testMatch: /.*\.setup\.ts/ },
		{
			name: "desktop",
			dependencies: ["setup"],
			grepInvert: /@phone-only/,
			use: { viewport: { width: 1280, height: 900 }, storageState: MAIN_STATE },
		},
		{
			name: "phone",
			dependencies: ["setup"],
			grep: /@phone/,
			use: {
				viewport: { width: 390, height: 844 },
				hasTouch: true,
				isMobile: true,
				storageState: MAIN_STATE,
			},
		},
	],
	webServer: {
		command: "node e2e/server/launch.ts",
		cwd: join(import.meta.dirname, ".."),
		// The launcher says when the server answers (it explains why Playwright does
		// not probe the port). Always a fresh database: no server is ever reused.
		wait: { stdout: new RegExp(READY_LINE) },
		timeout: 120_000,
		stdout: "pipe",
		stderr: "pipe",
	},
});
