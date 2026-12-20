/**
 * The clinic's logo as a file: which image formats are accepted and how to
 * recognise one from its own bytes. Nothing here trusts a file name or the
 * type a browser declares; SVG is left out on purpose (it can carry scripts).
 */

export const LOGO_CONTENT_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export type LogoContentType = (typeof LOGO_CONTENT_TYPES)[number];

/** The largest logo file that is stored (1 MB). */
export const MAX_LOGO_BYTES = 1024 * 1024;
/** The longest side, in pixels, a stored logo may have. */
export const MAX_LOGO_SIDE = 2000;

export interface LogoImage {
	contentType: LogoContentType;
	width: number;
	height: number;
}

interface Size {
	width: number;
	height: number;
}

function viewOf(bytes: Uint8Array): DataView {
	return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function startsWith(bytes: Uint8Array, signature: number[], at = 0): boolean {
	if (bytes.length < at + signature.length) return false;
	return signature.every((byte, index) => bytes[at + index] === byte);
}

function ascii(text: string): number[] {
	return Array.from(text, (char) => char.charCodeAt(0));
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** PNG: the signature, then the IHDR chunk with width and height. */
function pngSize(bytes: Uint8Array): Size | null {
	if (!startsWith(bytes, PNG_SIGNATURE) || !startsWith(bytes, ascii("IHDR"), 12)) {
		return null;
	}
	if (bytes.length < 24) return null;
	const view = viewOf(bytes);
	return { width: view.getUint32(16), height: view.getUint32(20) };
}

/** Markers that start a frame (SOF0–SOF15, minus the three that are tables). */
function isJpegFrameMarker(marker: number): boolean {
	return marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
}

/** Markers that stand alone, with no length after them. */
function isJpegBareMarker(marker: number): boolean {
	return marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8);
}

/** JPEG: walks the segments up to the frame header, which has the size. */
function jpegSize(bytes: Uint8Array): Size | null {
	if (!startsWith(bytes, [0xff, 0xd8, 0xff])) return null;
	const view = viewOf(bytes);
	let at = 2;
	while (at + 9 <= bytes.length) {
		if (bytes[at] !== 0xff) return null;
		const marker = bytes[at + 1] as number;
		if (marker === 0xff) at += 1;
		else if (isJpegBareMarker(marker)) at += 2;
		else if (isJpegFrameMarker(marker)) {
			return { width: view.getUint16(at + 7), height: view.getUint16(at + 5) };
		} else at += 2 + view.getUint16(at + 2);
	}
	return null;
}

/** WebP, lossy: the frame header after the start code. */
function vp8Size(bytes: Uint8Array, view: DataView): Size | null {
	if (bytes.length < 30 || !startsWith(bytes, [0x9d, 0x01, 0x2a], 23)) return null;
	return {
		width: view.getUint16(26, true) & 0x3fff,
		height: view.getUint16(28, true) & 0x3fff,
	};
}

/** WebP, lossless: 14 bits of width and 14 of height after the signature byte. */
function vp8lSize(bytes: Uint8Array, view: DataView): Size | null {
	if (bytes.length < 25 || bytes[20] !== 0x2f) return null;
	const bits = view.getUint32(21, true);
	return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
}

/** WebP, extended: the canvas size, 24 bits each. */
function vp8xSize(bytes: Uint8Array, view: DataView): Size | null {
	if (bytes.length < 30) return null;
	const side = (at: number) =>
		(view.getUint16(at, true) | ((bytes[at + 2] as number) << 16)) + 1;
	return { width: side(24), height: side(27) };
}

/** WebP: a RIFF container whose first chunk says which of the three kinds it is. */
function webpSize(bytes: Uint8Array): Size | null {
	if (!startsWith(bytes, ascii("RIFF")) || !startsWith(bytes, ascii("WEBP"), 8)) {
		return null;
	}
	const view = viewOf(bytes);
	if (startsWith(bytes, ascii("VP8 "), 12)) return vp8Size(bytes, view);
	if (startsWith(bytes, ascii("VP8L"), 12)) return vp8lSize(bytes, view);
	if (startsWith(bytes, ascii("VP8X"), 12)) return vp8xSize(bytes, view);
	return null;
}

const SIZE_READERS: [LogoContentType, (bytes: Uint8Array) => Size | null][] = [
	["image/png", pngSize],
	["image/jpeg", jpegSize],
	["image/webp", webpSize],
];

/**
 * What an image file is, read from its first bytes: the format (by signature)
 * and the size in pixels (from the format's own header). Null when it is not a
 * PNG, a JPEG or a WebP, or when the header is cut short or says zero pixels.
 * The pixels themselves are not decoded.
 *
 * Example: `inspectLogo(pngBytes)` → `{ contentType: "image/png", width: 64,
 * height: 32 }`; `inspectLogo(textBytes)` → `null`.
 */
export function inspectLogo(bytes: Uint8Array): LogoImage | null {
	for (const [contentType, sizeOf] of SIZE_READERS) {
		const size = sizeOf(bytes);
		if (size === null) continue;
		if (size.width < 1 || size.height < 1) return null;
		return { contentType, ...size };
	}
	return null;
}

export const LOGO_NOT_AN_IMAGE =
	"O arquivo não é uma imagem PNG, JPEG ou WebP. Escolha outra imagem.";
export const LOGO_TOO_HEAVY = "A imagem é grande demais: o limite é 1 MB.";
export const LOGO_TOO_WIDE = `A imagem é grande demais: o limite é ${MAX_LOGO_SIDE} pixels de lado.`;

/**
 * Why a file cannot be the clinic's logo (the message the user reads), or the
 * image it is. Size comes first: a huge file is not inspected.
 *
 * Example: `checkLogo(new Uint8Array(2_000_000))` → `{ problem: "A imagem é
 * grande demais: o limite é 1 MB." }`.
 */
export function checkLogo(
	bytes: Uint8Array,
): { problem: string } | { image: LogoImage } {
	if (bytes.length > MAX_LOGO_BYTES) return { problem: LOGO_TOO_HEAVY };
	const image = inspectLogo(bytes);
	if (image === null) return { problem: LOGO_NOT_AN_IMAGE };
	if (Math.max(image.width, image.height) > MAX_LOGO_SIDE) {
		return { problem: LOGO_TOO_WIDE };
	}
	return { image };
}

/**
 * The size an image should be drawn at so its longest side is at most
 * `maxSide`, keeping the proportion; an image already within it is not
 * enlarged.
 *
 * Example: `fitWithin({ width: 2000, height: 1000 }, 512)` →
 * `{ width: 512, height: 256 }`.
 */
export function fitWithin(size: Size, maxSide: number): Size {
	const longest = Math.max(size.width, size.height);
	if (longest <= maxSide) return { width: size.width, height: size.height };
	const scale = maxSide / longest;
	return {
		width: Math.max(1, Math.round(size.width * scale)),
		height: Math.max(1, Math.round(size.height * scale)),
	};
}

/**
 * The public address of a logo image, from its token. The token is the whole
 * permission: the address works without a session (the login shows it).
 *
 * Example: `publicLogoPath("9f86…")` → `"/api/logos/9f86…"`.
 */
export function publicLogoPath(token: string): string {
	return `/api/logos/${encodeURIComponent(token)}`;
}
