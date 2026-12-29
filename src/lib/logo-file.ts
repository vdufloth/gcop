/**
 * Prepares the image a user picked as the clinic's logo, in the browser: says
 * at once when the file is not an accepted image, and shrinks a large one so
 * what is stored stays small. The server checks everything again
 * (`saveClinicLogo`); this only spares the trip and the storage.
 */
import {
	fitWithin,
	inspectLogo,
	LOGO_NOT_AN_IMAGE,
	LOGO_TOO_HEAVY,
	type LogoImage,
	MAX_LOGO_BYTES,
} from "../core/domain/logo.ts";

/** A logo is shown small: this is the longest side that gets stored. */
export const LOGO_TARGET_SIDE = 512;
/** A file larger than this is not even opened by the browser (15 MB). */
export const MAX_LOGO_SOURCE_BYTES = 15 * 1024 * 1024;
export const LOGO_SOURCE_TOO_HEAVY =
	"O arquivo é grande demais: escolha uma imagem de até 15 MB.";

export type LogoPlan = { send: "as-is" } | { send: "resized" } | { problem: string };

/**
 * What to do with a picked file, given its bytes: refuse it, send it as it is
 * (already small) or draw it smaller first.
 *
 * Example: `planLogoUpload(bytesOfA4000pxPhoto)` → `{ send: "resized" }`;
 * `planLogoUpload(textBytes)` → `{ problem: "O arquivo não é uma imagem…" }`.
 */
export function planLogoUpload(bytes: Uint8Array): LogoPlan {
	if (bytes.length > MAX_LOGO_SOURCE_BYTES) return { problem: LOGO_SOURCE_TOO_HEAVY };
	const image = inspectLogo(bytes);
	if (image === null) return { problem: LOGO_NOT_AN_IMAGE };
	return isSmallEnough(image, bytes.length) ? { send: "as-is" } : { send: "resized" };
}

function isSmallEnough(image: LogoImage, byteLength: number): boolean {
	const longest = Math.max(image.width, image.height);
	return longest <= LOGO_TARGET_SIDE && byteLength <= MAX_LOGO_BYTES;
}

function encoded(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
	return new Promise((resolve) => canvas.toBlob(resolve, type, 0.9));
}

/**
 * The image drawn with its longest side at `LOGO_TARGET_SIDE`, as WebP (PNG
 * where the browser cannot write WebP). Null when the browser cannot decode it.
 */
async function resizedLogo(file: Blob): Promise<Blob | null> {
	const bitmap = await createImageBitmap(file).catch(() => null);
	if (!bitmap) return null;
	const size = fitWithin(bitmap, LOGO_TARGET_SIDE);
	const canvas = Object.assign(document.createElement("canvas"), size);
	canvas.getContext("2d")?.drawImage(bitmap, 0, 0, size.width, size.height);
	bitmap.close();
	// A browser that cannot write WebP answers a PNG, which is accepted too.
	return encoded(canvas, "image/webp");
}

async function canDraw(file: Blob): Promise<boolean> {
	const bitmap = await createImageBitmap(file).catch(() => null);
	bitmap?.close();
	return bitmap !== null;
}

/**
 * The image as a `data:` address, to be shown before it is sent. Not a `blob:`
 * one: the page's CSP does not let images come from there, and a `data:` address
 * is plain text, gone with the screen that holds it (nothing to revoke).
 * Browser only.
 *
 * Example: `<img src={await dataUrlOf(prepared.file)} />`.
 */
export function dataUrlOf(file: Blob): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result));
		reader.onerror = () => reject(reader.error);
		reader.readAsDataURL(file);
	});
}

/**
 * The file to upload for a picked image, or the reason it cannot be the logo.
 * Browser only.
 *
 * Example: `const prepared = await prepareLogoFile(input.files[0]);
 * if ("problem" in prepared) show(prepared.problem); else upload(prepared.file)`.
 */
export async function prepareLogoFile(
	file: Blob,
): Promise<{ file: Blob } | { problem: string }> {
	if (file.size > MAX_LOGO_SOURCE_BYTES) return { problem: LOGO_SOURCE_TOO_HEAVY };
	const plan = planLogoUpload(new Uint8Array(await file.arrayBuffer()));
	if ("problem" in plan) return plan;
	if (plan.send === "as-is") {
		// The header says it is an image; the preview must have something to draw.
		return (await canDraw(file)) ? { file } : { problem: LOGO_NOT_AN_IMAGE };
	}
	const resized = await resizedLogo(file);
	if (!resized) return { problem: LOGO_NOT_AN_IMAGE };
	return resized.size > MAX_LOGO_BYTES
		? { problem: LOGO_TOO_HEAVY }
		: { file: resized };
}
