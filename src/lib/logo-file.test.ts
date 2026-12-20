import { describe, expect, it } from "vitest";
import { LOGO_NOT_AN_IMAGE, MAX_LOGO_BYTES } from "../core/domain/logo.ts";
import { jpegHeader, pngImage, svgFile, textFile } from "../test-support/images.ts";
import {
	LOGO_SOURCE_TOO_HEAVY,
	LOGO_TARGET_SIDE,
	MAX_LOGO_SOURCE_BYTES,
	planLogoUpload,
} from "./logo-file.ts";

describe("planLogoUpload", () => {
	it("sends a small image as it is", () => {
		expect(planLogoUpload(pngImage(LOGO_TARGET_SIDE, 100))).toEqual({ send: "as-is" });
	});

	it("resizes an image with a side above the target", () => {
		expect(planLogoUpload(jpegHeader(LOGO_TARGET_SIDE + 1, 100))).toEqual({
			send: "resized",
		});
	});

	it("re-encodes a small image that is too heavy to store", () => {
		const heavy = new Uint8Array(MAX_LOGO_BYTES + 1);
		heavy.set(pngImage(100, 100));
		expect(planLogoUpload(heavy)).toEqual({ send: "resized" });
	});

	it("refuses what is not a PNG, a JPEG or a WebP", () => {
		expect(planLogoUpload(textFile())).toEqual({ problem: LOGO_NOT_AN_IMAGE });
		expect(planLogoUpload(svgFile())).toEqual({ problem: LOGO_NOT_AN_IMAGE });
	});

	it("refuses a file too large to open", () => {
		expect(planLogoUpload(new Uint8Array(MAX_LOGO_SOURCE_BYTES + 1))).toEqual({
			problem: LOGO_SOURCE_TOO_HEAVY,
		});
	});
});
