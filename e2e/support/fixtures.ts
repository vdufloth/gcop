// Playwright reads the first parameter of a fixture as a destructuring pattern,
// so fixtures without dependencies are written `({}, use)` (the lint rule is off for this file).
import {
	type Browser,
	type BrowserContext,
	type BrowserContextOptions,
	test as base,
	expect,
	type Page,
	type Response,
	type TestInfo,
} from "@playwright/test";
import { SUITE_PASSWORD, type SuiteUser } from "./accounts.ts";
import { accountMenu, askToSignOut } from "./screen.ts";
import { SUITE_NOW } from "./suite-env.ts";

/*
 * The `test` every spec imports. On top of Playwright's it:
 *
 * - pins the browser clock to the same instant as the server's (SUITE_NOW);
 * - fails a test whose pages logged a console error, threw, or got a failed
 *   request or an HTTP error, unless the test declared it (`expectProblem`);
 * - makes `page.goto` and `page.reload` wait for the app to start on the page
 *   (`waitForApp`);
 * - gives each test its own client address, so sign-in limits (counted per
 *   address) of one test never reach another.
 */

/**
 * Runs in the page before any script: "now" starts at `startsAt` and runs from
 * there. Only `new Date()` and `Date.now()` are shifted: `Date()` called
 * without `new` (which answers a string) throws on a class, and nothing in
 * the app calls it.
 */
function shiftBrowserClock(startsAt: string): void {
	const RealDate = Date;
	const offset = new RealDate(startsAt).getTime() - RealDate.now();
	class ShiftedDate extends RealDate {
		constructor(...args: unknown[]) {
			if (args.length === 0) super(RealDate.now() + offset);
			else super(...(args as ConstructorParameters<typeof RealDate>));
		}

		static now(): number {
			return RealDate.now() + offset;
		}
	}
	globalThis.Date = ShiftedDate as DateConstructor;
}

let addressesGiven = 0;

/** A client address no other test of the run has: the server counts sign-ins per address. */
function nextClientAddress(testInfo: TestInfo): string {
	addressesGiven += 1;
	const worker = testInfo.workerIndex % 250;
	return `10.${worker}.${Math.floor(addressesGiven / 250) % 250}.${(addressesGiven % 250) + 1}`;
}

/**
 * How each browser names a request it gave up on by itself because the page
 * moved on: Chromium, then WebKit.
 */
const GIVEN_UP = /^net::ERR_ABORTED$|cancelled$/i;

/** What WebKit also writes to the console about a `fetch` it gave up on that way. */
const GIVEN_UP_LOG = /^Fetch API cannot load \S+ due to access control checks\.$/;

/**
 * Collects what went wrong in the pages of a context. A request the browser
 * itself gave up on is not a problem of the app, and the console line browsers
 * write for every HTTP error repeats the response that is already recorded.
 */
function watchProblems(context: BrowserContext, problems: string[]): void {
	const isWebKit = context.browser()?.browserType().name() === "webkit";
	context.on("weberror", (error) => problems.push(`page error: ${error.error()}`));
	context.on("console", (message) => {
		if (message.type() !== "error") return;
		if (message.text().startsWith("Failed to load resource")) return;
		if (isWebKit && GIVEN_UP_LOG.test(message.text())) return;
		problems.push(`console error: ${message.text()} (${message.page()?.url()})`);
	});
	context.on("requestfailed", (request) => {
		const reason = request.failure()?.errorText ?? "";
		if (GIVEN_UP.test(reason)) return;
		problems.push(`request failed: ${request.method()} ${request.url()} ${reason}`);
	});
	context.on("response", (response) => {
		if (response.status() < 400) return;
		const request = response.request();
		problems.push(`HTTP ${response.status()}: ${request.method()} ${response.url()}`);
	});
}

/**
 * Runs in the page: whether the app has taken over. Until then the body is
 * `aria-busy` (what a screen reader announces as "loading") and the controls
 * ignore taps (src/lib/app-ready.ts). A page the app does not render (the
 * service worker's offline page) is never busy.
 */
function appHasStarted(): boolean {
	return document.body !== null && document.body.getAttribute("aria-busy") !== "true";
}

/**
 * Makes every page of the context wait, after `goto` and `reload`, until the
 * app has started on it. The server sends the whole screen as HTML, so a
 * button is visible before it works; the app ignores taps until then (and
 * says so with `aria-busy` on the body), and this waits for that mark to go.
 */
function waitForApp(context: BrowserContext): void {
	const startedAfter = <Args extends unknown[]>(
		page: Page,
		load: (...args: Args) => Promise<Response | null>,
	) => {
		return async (...args: Args): Promise<Response | null> => {
			const response = await load(...args);
			const html = (await response?.headerValue("content-type"))?.includes("html");
			if (html) await page.waitForFunction(appHasStarted);
			return response;
		};
	};
	const patch = (page: Page) => {
		page.goto = startedAfter(page, page.goto.bind(page));
		page.reload = startedAfter(page, page.reload.bind(page));
	};
	for (const page of context.pages()) patch(page);
	context.on("page", patch);
}

interface SuiteFixtures {
	/** Whether the test runs in a phone project (390 px wide). */
	isPhone: boolean;
	/**
	 * Declares a problem the test causes on purpose (a refused sign-in, a 404
	 * page). Anything the patterns do not match still fails the test.
	 *
	 * Example: `expectProblem(/HTTP 401: POST .*sign-in/)`.
	 */
	expectProblem(pattern: RegExp): void;
	/**
	 * Another browser (its own cookies and storage), watched like the test's
	 * own and closed when the test ends. Without `storageState` it starts with
	 * the project's session; pass `SIGNED_OUT` or another user's state.
	 *
	 * Example: `const other = await openBrowser({ storageState: SIGNED_OUT })`.
	 */
	openBrowser(options?: BrowserContextOptions): Promise<Page>;
	/** Internal: what the pages of this test reported. */
	problems: { found: string[]; expected: RegExp[] };
}

async function newWatchedContext(
	browser: Browser,
	options: BrowserContextOptions,
	problems: string[],
	address: Record<string, string>,
): Promise<BrowserContext> {
	const context = await browser.newContext({ extraHTTPHeaders: address, ...options });
	await context.addInitScript(shiftBrowserClock, SUITE_NOW);
	watchProblems(context, problems);
	waitForApp(context);
	return context;
}

export const test = base.extend<SuiteFixtures>({
	extraHTTPHeaders: async ({}, use, testInfo) => {
		await use({ "x-forwarded-for": nextClientAddress(testInfo) });
	},

	isPhone: async ({}, use, testInfo) => {
		await use(testInfo.project.name.startsWith("phone"));
	},

	problems: [
		async ({}, use) => {
			const problems = { found: [] as string[], expected: [] as RegExp[] };
			await use(problems);
			const unexpected = problems.found.filter(
				(problem) => !problems.expected.some((pattern) => pattern.test(problem)),
			);
			expect(unexpected, "console errors, page errors and failed requests").toEqual([]);
		},
		{ auto: true },
	],

	expectProblem: async ({ problems }, use) => {
		await use((pattern) => problems.expected.push(pattern));
	},

	context: async ({ context, problems }, use) => {
		await context.addInitScript(shiftBrowserClock, SUITE_NOW);
		watchProblems(context, problems.found);
		waitForApp(context);
		await use(context);
	},

	openBrowser: async ({ browser, problems, serviceWorkers }, use, testInfo) => {
		const opened: BrowserContext[] = [];
		await use(async (options = {}) => {
			// Same service-worker setting as the test's own browser, unless given.
			options = { serviceWorkers, ...options };
			// An address of its own, like the test's: its sign-ins get their own limit.
			const address = { "x-forwarded-for": nextClientAddress(testInfo) };
			const context = await newWatchedContext(
				browser,
				options,
				problems.found,
				address,
			);
			opened.push(context);
			return context.newPage();
		});
		for (const context of opened) await context.close();
	},
});

export { expect };

/**
 * Signs in through the login screen and waits for the clinic to open. Use it
 * only where the flow itself needs a fresh session; everything else reuses the
 * saved ones (support/sessions.ts).
 *
 * Example: `await signIn(page, MAIN_USER)`.
 */
export async function signIn(
	page: Page,
	user: SuiteUser,
	password: string = SUITE_PASSWORD,
): Promise<void> {
	await page.goto("/login");
	await page.getByLabel("E-mail").fill(user.email);
	await page.getByLabel("Senha").fill(password);
	await page.getByRole("button", { name: "Entrar" }).click();
	await expect(accountMenu(page)).toBeVisible();
}

/**
 * Signs out through "Sair" in the account menu, the only one on every layout,
 * and its confirmation. Only for a session of the test's own (`signIn`).
 *
 * Example: `await signOut(page)`.
 */
export async function signOut(page: Page): Promise<void> {
	const asking = await askToSignOut(page);
	await asking.getByRole("button", { name: "Sair", exact: true }).click();
}
