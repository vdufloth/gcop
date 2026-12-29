import { inflateSync } from "node:zlib";
import type { Locator } from "@playwright/test";

/*
 * Reads the text of a PDF printed by Chromium, with nothing but Node: enough
 * to check what a printed report says without adding a PDF library to the
 * project. It understands the PDFs Chromium writes (plain objects, deflated
 * streams, composite fonts with a ToUnicode map, one page tree level) and
 * says so, instead of guessing, when a file is not like that. Glyph codes
 * are two bytes in composite fonts and one byte in the Type 3 fonts Chromium
 * writes for variable fonts (the app's themes use them); each font's
 * ToUnicode map says which (`codespacerange`).
 */

export interface PdfText {
	/** The document title: what the browser suggests as the file name. */
	title: string;
	/** Text of each page, in drawing order, with single spaces. */
	pages: string[];
	/** Width and height of the first page, in points (A4 is 595 × 842). */
	size: { width: number; height: number };
}

type PdfObjects = Map<number, string>;
/** A font's glyph codes (hex, upper case) → the text each stands for, and the code width. */
interface GlyphMap {
	/** Hex digits per glyph code: 4 (composite fonts) or 2 (Type 3 fonts). */
	digits: number;
	text: Map<string, string>;
}

/** PDF bytes as text, one character per byte, so offsets and binary streams survive. */
function latin1(bytes: Uint8Array): string {
	return Buffer.from(bytes).toString("latin1");
}

function readObjects(source: string): PdfObjects {
	const objects: PdfObjects = new Map();
	for (const match of source.matchAll(/(\d+) 0 obj\s*([\s\S]*?)\s*endobj/g)) {
		objects.set(Number(match[1]), match[2]);
	}
	return objects;
}

function objectOf(objects: PdfObjects, id: number): string {
	const body = objects.get(id);
	if (body === undefined) {
		throw new Error(`PDF object ${id} not found; expected "${id} 0 obj … endobj".`);
	}
	return body;
}

/** The decoded stream of an object (Chromium deflates every text stream). */
function streamOf(objects: PdfObjects, id: number): string {
	const body = objectOf(objects, id);
	const start = body.indexOf("stream");
	const end = body.lastIndexOf("endstream");
	if (start < 0 || end < 0 || !body.slice(0, start).includes("/FlateDecode")) {
		throw new Error(
			`PDF object ${id} is not a deflated stream; expected /FlateDecode.`,
		);
	}
	const raw = body.slice(start + "stream".length, end).replace(/^\r?\n/, "");
	return inflateSync(Buffer.from(raw, "latin1")).toString("latin1");
}

function textOfHex(hex: string): string {
	let text = "";
	for (let at = 0; at + 4 <= hex.length; at += 4) {
		text += String.fromCharCode(Number.parseInt(hex.slice(at, at + 4), 16));
	}
	return text;
}

function addRange(glyphs: GlyphMap, from: string, to: string, first: string): void {
	const start = Number.parseInt(from, 16);
	const firstCode = Number.parseInt(first, 16);
	for (let code = start; code <= Number.parseInt(to, 16); code += 1) {
		const key = code.toString(16).toUpperCase().padStart(glyphs.digits, "0");
		glyphs.text.set(key, String.fromCharCode(firstCode + code - start));
	}
}

/** Reads a ToUnicode map: `<glyph> <text>` pairs and `<from> <to> <first>` ranges. */
function readGlyphMap(cmap: string): GlyphMap {
	const space = /begincodespacerange\s*<([0-9A-Fa-f]+)>/.exec(cmap);
	const digits = space?.[1].length ?? 4;
	const glyphs: GlyphMap = { digits, text: new Map() };
	const code = `([0-9A-Fa-f]{${digits}})`;
	for (const block of cmap.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
		for (const pair of block[1].matchAll(
			new RegExp(`<${code}>\\s*<([0-9A-Fa-f]+)>`, "g"),
		)) {
			glyphs.text.set(pair[1].toUpperCase(), textOfHex(pair[2]));
		}
	}
	for (const block of cmap.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
		const ranges = block[1].matchAll(
			new RegExp(`<${code}>\\s*<${code}>\\s*<([0-9A-Fa-f]{4})>`, "g"),
		);
		for (const range of ranges) addRange(glyphs, range[1], range[2], range[3]);
	}
	return glyphs;
}

/** The glyph maps of a page's fonts, by the name the page calls each font ("F4"). */
function fontsOf(objects: PdfObjects, page: string): Map<string, GlyphMap> {
	const fonts = new Map<string, GlyphMap>();
	const listed = /\/Font\s*<<([^>]*)>>/.exec(page)?.[1] ?? "";
	for (const font of listed.matchAll(/\/(\w+) (\d+) 0 R/g)) {
		const unicode = /\/ToUnicode (\d+) 0 R/.exec(objectOf(objects, Number(font[2])));
		if (!unicode) {
			throw new Error(
				`PDF font ${font[1]} has no /ToUnicode map; its text cannot be read.`,
			);
		}
		fonts.set(font[1], readGlyphMap(streamOf(objects, Number(unicode[1]))));
	}
	return fonts;
}

function glyphsText(hex: string, glyphs: GlyphMap | undefined): string {
	if (!glyphs) return "";
	let text = "";
	for (let at = 0; at + glyphs.digits <= hex.length; at += glyphs.digits) {
		text += glyphs.text.get(hex.slice(at, at + glyphs.digits).toUpperCase()) ?? "";
	}
	return text;
}

/**
 * Text of a content stream: the shown strings in drawing order. Each text
 * object (`BT`) and each new text position (`Tm`) starts a new piece.
 */
function contentText(content: string, fonts: Map<string, GlyphMap>): string {
	let text = "";
	let glyphs: GlyphMap | undefined;
	const tokens = content.matchAll(/\/(\w+) [\d.]+ Tf|\b(BT|Tm)\b|<([0-9A-Fa-f]+)>/g);
	for (const [, font, mark, hex] of tokens) {
		if (font) glyphs = fonts.get(font);
		else if (mark) text += " ";
		else text += glyphsText(hex, glyphs);
	}
	// A font may draw "fi" as one ligature glyph; NFKC writes it back as two letters.
	return text.normalize("NFKC").replace(/\s+/g, " ").trim();
}

function pageText(objects: PdfObjects, page: string): string {
	const contents = /\/Contents (\d+) 0 R/.exec(page);
	if (!contents) {
		throw new Error(
			"PDF page without a single /Contents stream; expected one reference.",
		);
	}
	return contentText(streamOf(objects, Number(contents[1])), fontsOf(objects, page));
}

/** The pages in reading order: the kids of the page tree's root. */
function pagesOf(objects: PdfObjects): string[] {
	const tree = [...objects.values()].find((body) => /\/Type \/Pages\b/.test(body));
	const kids = tree ? /\/Kids \[([^\]]*)\]/.exec(tree)?.[1] : undefined;
	if (kids === undefined) {
		throw new Error(
			"PDF without a page tree; expected an object of /Type /Pages with /Kids.",
		);
	}
	return [...kids.matchAll(/(\d+) 0 R/g)].map((kid) =>
		objectOf(objects, Number(kid[1])),
	);
}

function titleOf(source: string): string {
	const hex = /\/Title <FEFF([0-9A-Fa-f]*)>/.exec(source)?.[1];
	if (hex !== undefined) return textOfHex(hex);
	return /\/Title \(([^)]*)\)/.exec(source)?.[1] ?? "";
}

function sizeOf(page: string): PdfText["size"] {
	const box = /\/MediaBox \[\s*[\d.]+ [\d.]+ ([\d.]+) ([\d.]+)\s*\]/.exec(page);
	if (!box) throw new Error("PDF page without /MediaBox; expected [0 0 width height].");
	return { width: Number(box[1]), height: Number(box[2]) };
}

/**
 * Example: `const { pages, title } = readPdfText(await page.pdf())`.
 */
export function readPdfText(bytes: Uint8Array): PdfText {
	const source = latin1(bytes);
	if (!source.startsWith("%PDF-")) {
		throw new Error(
			`Not a PDF: starts with "${source.slice(0, 8)}", expected "%PDF-".`,
		);
	}
	const objects = readObjects(source);
	const pages = pagesOf(objects);
	if (pages.length === 0) throw new Error("PDF with no pages; expected at least one.");
	return {
		title: titleOf(source),
		pages: pages.map((page) => pageText(objects, page)),
		size: sizeOf(pages[0]),
	};
}

/**
 * How many pictures the PDF holds: an image drawn on two pages is one, and the
 * separate mask of a transparent one does not count.
 *
 * Example: a report with the clinic's logo → `1`.
 */
export function countImages(bytes: Uint8Array): number {
	const objects = readObjects(latin1(bytes));
	const pictures = [...objects.values()].filter((body) =>
		/\/Subtype \/Image\b/.test(body.split("stream")[0] ?? ""),
	);
	const masks = pictures.filter((body) => /\/SMask \d+ 0 R/.test(body)).length;
	return pictures.length - masks;
}

/**
 * Hides the first rows of a table's body, so one page prints lists of many
 * lengths. Hidden, not taken out: React still finds its own elements.
 *
 * Example: `await keepLastRows(page.locator("article tbody"), 12)`.
 */
export async function keepLastRows(body: Locator, count: number): Promise<void> {
	await body.evaluate((node, kept) => {
		const rows = [...node.children] as HTMLElement[];
		rows.forEach((row, at) => {
			row.style.display = at < rows.length - kept ? "none" : "";
		});
	}, count);
}
