import { PaperStyle } from "../../../../components/paper.tsx";

/**
 * Print rules of the partner report, mounted only while the report is on
 * screen: the same page is what gets printed or saved as PDF. A4 with margins,
 * table headers repeated on every page and no row split between two pages.
 * The app's header and navigation leave the paper on their own (`print:hidden`
 * in the clinic layout and in `clinic-nav.tsx`), on every screen.
 *
 * Every page is numbered at the bottom, and the pages after the first say on
 * top whose report it is (`runningHead`): page-margin boxes, which Chromium
 * prints since version 131 and other browsers simply leave out.
 *
 * The totals never land alone on the last page: they are the last rows of the
 * last table (`PaperTotalRow`), and no break is allowed before any of the last
 * three rows of a table, so a line of the month goes to the next page with
 * them. A month without material says so in the commissions' own table
 * (`PaperNoMaterialRows`), not in a section after it. One without commissions
 * says so in a section of two lines, which stays whole. A section's heading and
 * note never stay behind on the page before its content.
 *
 * The clinic's theme shows only in its primary colour, sparingly: the
 * headings and the rules (under the letterhead, above the total). That
 * colour has at least 4.5:1 on white in every theme, so it stays legible on
 * paper and printed in grey. The section headings ("Comissões", ...) are
 * semibold, on screen too, so the hierarchy does not depend on the colour
 * nor on how heavy the theme's heading face is.
 *
 * `.partner-report` marks the printable area (see `-statement.tsx`).
 */
const REPORT_RULES = `
.partner-report h3 { font-weight: 600; }
@media print {
	.partner-report .report-total > * { border-top: 0.6mm solid var(--primary); }
	.partner-report tbody tr:nth-last-child(-n+3) { break-before: avoid; page-break-before: avoid; }
	.partner-report section > div:first-child { break-after: avoid; page-break-after: avoid; }
	.partner-report section:not(:has(table)) { break-inside: avoid; page-break-inside: avoid; }
}
`;

/**
 * Example: `<ReportPrintStyle runningHead="Parceira A – março de 2027" />`.
 */
export function ReportPrintStyle({ runningHead }: { runningHead: string }) {
	return <PaperStyle runningHead={runningHead} extra={REPORT_RULES} />;
}
