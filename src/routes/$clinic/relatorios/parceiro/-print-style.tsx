/**
 * Print rules of the partner report, mounted only while the report is on
 * screen: the same page is what gets printed or saved as PDF. A4 with margins,
 * table headers repeated on every page and no row split between two pages.
 * The app's header and navigation leave the paper on their own (`print:hidden`
 * in the clinic layout and in `clinic-nav.tsx`), on every screen.
 *
 * `.partner-report` marks the printable area (see `-statement.tsx`).
 */
const PRINT_RULES = `
@page { size: A4 portrait; margin: 15mm 12mm; }
@media print {
	html, body { background: #fff !important; }
	[data-sonner-toaster] { display: none !important; }
	main { max-width: none !important; padding: 0 !important; }
	.partner-report { font-size: 10pt; }
	.partner-report thead { display: table-header-group; }
	.partner-report tr { break-inside: avoid; page-break-inside: avoid; }
	.partner-report h2, .partner-report h3 { break-after: avoid; page-break-after: avoid; }
	.partner-report .report-totals { break-inside: avoid; page-break-inside: avoid; }
}
`;

export function ReportPrintStyle() {
	return <style>{PRINT_RULES}</style>;
}
