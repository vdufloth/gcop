/**
 * Invented image files for tests, built byte by byte: a real PNG (it opens in
 * any viewer) and the smallest JPEG and WebP headers that state a size. No
 * real logo is ever used in this repository.
 */
import { crc32, deflateSync } from "node:zlib";

function bytesOf(...parts: (number[] | Uint8Array | string)[]): Uint8Array {
	const chunks = parts.map((part) =>
		typeof part === "string" ? Buffer.from(part, "latin1") : Buffer.from(part),
	);
	return new Uint8Array(Buffer.concat(chunks));
}

function uint32(value: number): number[] {
	return [value >>> 24, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

function uint16(value: number): number[] {
	return [(value >>> 8) & 0xff, value & 0xff];
}

function uint24LittleEndian(value: number): number[] {
	return [value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff];
}

function pngChunk(type: string, body: Uint8Array): Uint8Array {
	const typed = bytesOf(type, body);
	return bytesOf(uint32(body.length), typed, uint32(crc32(typed)));
}

/**
 * A valid one-colour PNG of the given size.
 *
 * Example: `pngImage(64, 32)` → the bytes of a 64×32 grey PNG.
 */
export function pngImage(width: number, height: number): Uint8Array {
	const header = bytesOf(uint32(width), uint32(height), [8, 0, 0, 0, 0]);
	// Each row: filter byte 0, then one grey byte per pixel.
	const pixels = new Uint8Array(height * (width + 1)).fill(0x80);
	for (let row = 0; row < height; row += 1) pixels[row * (width + 1)] = 0;
	return bytesOf(
		[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
		pngChunk("IHDR", header),
		pngChunk("IDAT", deflateSync(pixels)),
		pngChunk("IEND", new Uint8Array()),
	);
}

/** The start of a JPEG up to its frame header: enough to read the size. */
export function jpegHeader(width: number, height: number): Uint8Array {
	const app0 = bytesOf([0xff, 0xe0], uint16(16), "JFIF\0", [1, 1, 0, 0, 1, 0, 1, 0, 0]);
	const frame = bytesOf(
		[0xff, 0xc0],
		uint16(11),
		[8],
		uint16(height),
		uint16(width),
		[1, 1, 0x11, 0],
	);
	return bytesOf([0xff, 0xd8], app0, frame, [0xff, 0xd9]);
}

function riff(kind: string, body: Uint8Array): Uint8Array {
	const chunk = bytesOf(kind, uint32(body.length).reverse(), body);
	return bytesOf("RIFF", uint32(chunk.length + 4).reverse(), "WEBP", chunk);
}

/** The header of an extended WebP ("VP8X") with the given canvas size. */
export function webpHeader(width: number, height: number): Uint8Array {
	return riff(
		"VP8X",
		bytesOf(
			[0, 0, 0, 0],
			uint24LittleEndian(width - 1),
			uint24LittleEndian(height - 1),
		),
	);
}

/** The header of a lossless WebP ("VP8L"). */
export function webpLosslessHeader(width: number, height: number): Uint8Array {
	const bits = (width - 1) | ((height - 1) << 14);
	return riff("VP8L", bytesOf([0x2f], uint32(bits >>> 0).reverse(), [0, 0, 0]));
}

/** The header of a lossy WebP ("VP8 "). */
export function webpLossyHeader(width: number, height: number): Uint8Array {
	const size = [...uint16(width).reverse(), ...uint16(height).reverse()];
	return riff("VP8 ", bytesOf([0, 0, 0], [0x9d, 0x01, 0x2a], size, [0, 0]));
}

/** A text file, whatever its name says. */
export function textFile(): Uint8Array {
	return bytesOf("isto nao e uma imagem\n");
}

/** An SVG: an image, but one that can carry scripts, so it is not accepted. */
export function svgFile(): Uint8Array {
	return bytesOf('<svg xmlns="http://www.w3.org/2000/svg"><script>0</script></svg>');
}
