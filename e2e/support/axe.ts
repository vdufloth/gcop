import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

/**
 * What axe checks: WCAG 2.1 A and AA plus its best practices. A violation
 * of impact "moderate" or above fails the test: besides the serious ones
 * (names, labels, roles), that keeps heading order, one `main` and content
 * inside landmarks, all clean today. Only "minor" findings pass. Colour
 * contrast is checked too, in every theme (`color-contrast`; the token pairs
 * themselves are also checked by src/lib/theme-contrast.test.ts).
 */
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"];
const FAILING_IMPACTS = ["moderate", "serious", "critical"];

/**
 * The violations on the page as it is now, one line each (rule, impact, where).
 * `within` narrows it to a selector: an open menu hides the rest of the page
 * from screen readers, landmarks and heading included.
 */
export async function axeViolations(page: Page, within?: string): Promise<string[]> {
	// A dialog still fading in would be measured half transparent.
	await page.waitForFunction(() =>
		document.getAnimations().every((animation) => animation.playState !== "running"),
	);
	const builder = new AxeBuilder({ page }).withTags(AXE_TAGS);
	const result = await (within ? builder.include(within) : builder).analyze();
	return result.violations
		.filter((violation) => FAILING_IMPACTS.includes(violation.impact ?? ""))
		.map(
			(violation) =>
				`${violation.id} (${violation.impact}): ${violation.nodes
					.slice(0, 3)
					.map(
						(node) =>
							`${node.target.join(" ")} ${node.html.slice(0, 160)} ${(node.failureSummary ?? "").replace(/\s+/g, " ").slice(0, 240)}`,
					)
					.join(" | ")}`,
		);
}
