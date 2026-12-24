import { formatDate, type IsoDate } from "../../../../../../core/domain/dates.ts";
import { cssString } from "../../../../../../lib/css-string.ts";

/**
 * Print rules of a health form, mounted only while the form is on screen: the
 * same page is what gets printed or saved as PDF, on as many A4 pages as the
 * answers need. The pages after the first say on top whose form it is; every
 * page is numbered. No answer is split between pages, a heading never stays
 * behind its content, and the signature stays whole. The theme shows only in
 * its primary colour, like in the partner report.
 */
function printRules(runningHead: string): string {
	return `
@page {
	size: A4 portrait;
	margin: 14mm 13mm;
	@top-right { content: ${cssString(runningHead)}; font-size: 8pt; color: #555; }
	@bottom-right { content: "Página " counter(page) " de " counter(pages); font-size: 8pt; color: #555; }
}
@page :first { @top-right { content: none; } }
@media print {
	html, body { background: #fff !important; }
	[data-sonner-toaster] { display: none !important; }
	main { max-width: none !important; padding: 0 !important; }
	/* "exact": Chromium darkens coloured text on paper otherwise. */
	.health-form { font-size: 9.5pt; line-height: 1.35; print-color-adjust: exact; }
	.health-form h2, .health-form h3 { color: var(--primary); break-after: avoid; page-break-after: avoid; }
	.health-form .form-letterhead { border-bottom: 0.5mm solid var(--primary); }
	.health-form dl > div, .health-form .form-alerts, .health-form .form-signature {
		break-inside: avoid; page-break-inside: avoid;
	}
}
`;
}

export function HealthFormPrintStyle({ name, date }: { name: string; date: IsoDate }) {
	return <style>{printRules(`${name} – ficha de saúde de ${formatDate(date)}`)}</style>;
}
