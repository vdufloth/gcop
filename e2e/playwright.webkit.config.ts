import base from "./playwright.config.ts";
import { MAIN_STATE } from "./support/sessions.ts";

/*
 * The tests marked `@webkit`, on the engine of Safari: signing in, the moment
 * the app takes over the page, a form with
 * a date and an amount, the partner's report on paper and a session that ends
 * in the middle of a form. Same server, data and clock as the suite.
 *
 * Apart from `playwright.config.ts` so that `mise run e2e` never asks for
 * WebKit, which needs system libraries a computer may not have. The CI runs it
 * in a job that does not hold the publication (.github/workflows/ci.yml).
 *
 *   mise run e2e:webkit
 *
 * What only Chromium does (`page.pdf()`, for one) stays out. WebKit on Linux is
 * not an iPhone: the keyboard, the notch and the installed app are checked on a
 * real one.
 */
const engine = { browserName: "webkit" } as const;

export default {
	...base,
	projects: [
		{ name: "setup", testMatch: /.*\.setup\.ts/, use: engine },
		{
			name: "webkit",
			dependencies: ["setup"],
			grep: /@webkit/,
			use: {
				...engine,
				viewport: { width: 1280, height: 900 },
				storageState: MAIN_STATE,
			},
		},
		{
			// Starts with "phone": the `isPhone` of support/fixtures.ts.
			name: "phone-webkit",
			dependencies: ["setup"],
			grep: /@phone.*@webkit/,
			use: {
				...engine,
				viewport: { width: 390, height: 844 },
				hasTouch: true,
				isMobile: true,
				storageState: MAIN_STATE,
			},
		},
	],
};
