import { getRouteApi } from "@tanstack/react-router";
import { Printer } from "lucide-react";
import { cssString } from "../lib/css-string.ts";
import { printPage } from "../lib/print-page.ts";
import { ClinicLogo } from "./clinic-logo.tsx";
import { Button } from "./ui/button.tsx";

const clinicRoute = getRouteApi("/$clinic");

/** What the pages of a sheet are like; the rest is the same on every one. */
interface PaperPages {
	/** On top of the pages after the first: what the sheet is. */
	runningHead: string;
	orientation?: "portrait" | "landscape";
}

/**
 * The print rules every sheet shares: A4 with margins, numbered pages, the
 * running head and, inside `.paper-sheet`, the theme's primary colour on the
 * headings and under the letterhead. That colour has at least 4.5:1 on white in
 * every theme, so it stays legible on paper and printed in grey; the rest is
 * black and grey. The head and the numbers are page-margin boxes, which Chromium
 * prints since version 131 and other browsers simply leave out. The last row of
 * a table, its total, goes to another page only with the two rows before it.
 */
function paperRules({ runningHead, orientation = "portrait" }: PaperPages): string {
	return `
@page {
	size: A4 ${orientation};
	margin: 15mm 12mm;
	@top-right { content: ${cssString(runningHead)}; font-size: 8pt; color: #555; }
	@bottom-right { content: "Página " counter(page) " de " counter(pages); font-size: 8pt; color: #555; }
}
@page :first { @top-right { content: none; } }
@media print {
	html, body { background: #fff !important; }
	[data-sonner-toaster] { display: none !important; }
	main { max-width: none !important; padding: 0 !important; }
	.paper-sheet { font-size: 10pt; }
	.paper-sheet h2, .paper-sheet h3 { color: var(--primary); break-after: avoid; page-break-after: avoid; }
	.paper-sheet .paper-letterhead { border-bottom: 0.5mm solid var(--primary); padding-bottom: 2mm; margin-bottom: 1mm; }
	.paper-sheet td, .paper-sheet th { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
	.paper-sheet thead { display: table-header-group; }
	.paper-sheet tr { break-inside: avoid; page-break-inside: avoid; }
	.paper-sheet tbody tr:nth-last-child(-n+2) { break-before: avoid; page-break-before: avoid; }
}
`;
}

/**
 * Print rules of a screen that prints, mounted only while it is on screen; what
 * goes to paper is inside `.paper-sheet`. `extra`: the rules of that sheet alone.
 *
 * Example: `<PaperStyle runningHead="Parceira A – março de 2027" />`.
 */
export function PaperStyle({ extra = "", ...pages }: PaperPages & { extra?: string }) {
	return <style>{paperRules(pages) + extra}</style>;
}

/**
 * The clinic on top of a sheet: its logo (when it has one) and its name. Only
 * on paper: on screen the app's header already shows both.
 */
export function PaperLetterhead() {
	const { shell } = clinicRoute.useRouteContext();
	const { name, logoUrl } = shell.clinic;
	return (
		<div className="paper-letterhead hidden items-center gap-3 print:flex">
			<ClinicLogo src={logoUrl} name={name} className="max-h-[18mm] max-w-[50mm]" />
			<p className="text-sm">{name}</p>
		</div>
	);
}

/** Opens the browser's print dialog, once the images are in. */
export function PrintButton() {
	return (
		<Button size="sm" onClick={printPage}>
			<Printer aria-hidden="true" />
			Imprimir / salvar PDF
		</Button>
	);
}
