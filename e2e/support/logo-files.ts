import { crc32, deflateSync } from "node:zlib";
import type { TestInfo } from "@playwright/test";
import { WORKSHOPS, type Workshop } from "./workshops.ts";

/*
 * Invented files for the logo spec, built byte by byte (no image is kept in
 * the repository), and the clinics the spec uploads them to.
 */

/**
 * A clinic has one logo, and the phone and desktop runs of the spec file, like
 * its repetitions (`--repeat-each`), may go on at the same time: each gets a
 * clinic of its own from these small pools; the seed creates them all with the
 * main user as member.
 */
const POOLS: Record<"desktop" | "phone", Workshop[]> = {
	desktop: [
		WORKSHOPS.logo,
		{ slug: "oficina-logo-2", name: "Oficina Logo 2" },
		{ slug: "oficina-logo-3", name: "Oficina Logo 3" },
	],
	phone: [
		{ slug: "oficina-logo-4", name: "Oficina Logo 4" },
		{ slug: "oficina-logo-5", name: "Oficina Logo 5" },
		{ slug: "oficina-logo-6", name: "Oficina Logo 6" },
	],
};

export const LOGO_CLINICS: Workshop[] = [...POOLS.desktop, ...POOLS.phone];

/** The clinic of this project and repetition of the spec. */
export function logoClinicOf(testInfo: TestInfo): Workshop {
	const pool = testInfo.project.name === "phone" ? POOLS.phone : POOLS.desktop;
	return pool[testInfo.repeatEachIndex % pool.length];
}

function uint32(value: number): Buffer {
	const bytes = Buffer.alloc(4);
	bytes.writeUInt32BE(value);
	return bytes;
}

function pngChunk(type: string, body: Buffer): Buffer {
	const typed = Buffer.concat([Buffer.from(type, "latin1"), body]);
	return Buffer.concat([uint32(body.length), typed, uint32(crc32(typed))]);
}

/**
 * A valid one-colour PNG of the given size; `grey` tells two uploads apart.
 *
 * Example: `pngFile(300, 120)` → the bytes of a 300×120 grey PNG.
 */
export function pngFile(width: number, height: number, grey = 0x80): Buffer {
	const header = Buffer.concat([
		uint32(width),
		uint32(height),
		Buffer.from([8, 0, 0, 0, 0]),
	]);
	// Each row: filter byte 0, then one grey byte per pixel.
	const pixels = Buffer.alloc(height * (width + 1), grey);
	for (let row = 0; row < height; row += 1) pixels[row * (width + 1)] = 0;
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		pngChunk("IHDR", header),
		pngChunk("IDAT", deflateSync(pixels)),
		pngChunk("IEND", Buffer.alloc(0)),
	]);
}

/** `file` followed by zeros up to `size` bytes: a heavy file with the same header. */
export function paddedTo(file: Buffer, size: number): Buffer {
	return Buffer.concat([file, Buffer.alloc(Math.max(0, size - file.length))]);
}

export const TEXT_FILE: Buffer = Buffer.from(
	"Isto é um texto inventado, não uma imagem.\n",
);

/** An SVG that carries a script: the reason the format is refused. */
export const SVG_FILE: Buffer = Buffer.from(
	'<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script><rect width="10" height="10"/></svg>',
);

export const ONE_MEGABYTE = 1024 * 1024;
