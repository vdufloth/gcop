import { cssString } from "../../../../lib/css-string.ts";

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
 * The totals box never lands alone on the last page: no break is allowed
 * before it nor before the last two rows of the table above it, so those rows
 * go to the next page with it. A section without a table (no commission or no
 * material in the month) is two lines: it stays whole and with what comes
 * before it, otherwise the box would take only that note along. A section's
 * heading and note never stay behind on the page before its content.
 *
 * The clinic's theme shows only in its primary colour, sparingly: the
 * headings and the rules (under the letterhead, above the totals). That
 * colour has at least 4.5:1 on white in every theme, so it stays legible on
 * paper and printed in grey. The section headings ("Comissões", ...) are
 * semibold, on screen too, so the hierarchy does not depend on the colour
 * nor on how heavy the theme's heading face is.
 *
 * `.partner-report` marks the printable area (see `-statement.tsx`).
 */
function printRules(runningHead: string): string {
	return `
@page {
	size: A4 portrait;
	margin: 15mm 12mm;
	@top-right { content: ${cssString(runningHead)}; font-size: 8pt; color: #555; }
	@bottom-right { content: "Página " counter(page) " de " counter(pages); font-size: 8pt; color: #555; }
}
@page :first { @top-right { content: none; } }
.partner-report h3 { font-weight: 600; }
@media print {
	html, body { background: #fff !important; }
	[data-sonner-toaster] { display: none !important; }
	main { max-width: none !important; padding: 0 !important; }
	.partner-report { font-size: 10pt; }
	.partner-report h2, .partner-report h3 { color: var(--primary); }
	.partner-report .report-letterhead { border-bottom: 0.5mm solid var(--primary); padding-bottom: 2mm; margin-bottom: 1mm; }
	.partner-report .report-totals { border-top: 0.5mm solid var(--primary); }
	.partner-report thead { display: table-header-group; }
	.partner-report tr { break-inside: avoid; page-break-inside: avoid; }
	.partner-report h2, .partner-report h3 { break-after: avoid; page-break-after: avoid; }
	.partner-report tbody tr:nth-last-child(-n+2) { break-before: avoid; page-break-before: avoid; }
	.partner-report section > div:first-child { break-after: avoid; page-break-after: avoid; }
	.partner-report section:not(:has(table)) {
		break-inside: avoid; page-break-inside: avoid;
		break-before: avoid; page-break-before: avoid;
	}
	.partner-report .report-totals {
		break-inside: avoid; page-break-inside: avoid;
		break-before: avoid; page-break-before: avoid;
	}
}
`;
}

/**
 * Example: `<ReportPrintStyle runningHead="Parceira A – março de 2027" />`.
 */
export function ReportPrintStyle({ runningHead }: { runningHead: string }) {
	return <style>{printRules(runningHead)}</style>;
}
