import { describe, expect, it } from "vitest";
import {
	jpegHeader,
	pngImage,
	svgFile,
	textFile,
	webpHeader,
	webpLosslessHeader,
	webpLossyHeader,
} from "../../test-support/images.ts";
import {
	checkLogo,
	fitWithin,
	inspectLogo,
	LOGO_NOT_AN_IMAGE,
	LOGO_TOO_HEAVY,
	LOGO_TOO_WIDE,
	MAX_LOGO_BYTES,
	MAX_LOGO_SIDE,
} from "./logo.ts";

describe("inspectLogo", () => {
	it("recognises a PNG, a JPEG and the three kinds of WebP by their bytes", () => {
		expect(inspectLogo(pngImage(64, 32))).toEqual({
			contentType: "image/png",
			width: 64,
			height: 32,
		});
		expect(inspectLogo(jpegHeader(300, 120))).toEqual({
			contentType: "image/jpeg",
			width: 300,
			height: 120,
		});
		for (const webp of [webpHeader, webpLosslessHeader, webpLossyHeader]) {
			expect(inspectLogo(webp(512, 200)), webp.name).toEqual({
				contentType: "image/webp",
				width: 512,
				height: 200,
			});
		}
	});

	it("reads a view into a larger buffer from where the view starts", () => {
		const png = pngImage(10, 20);
		const padded = new Uint8Array(png.length + 7);
		padded.set(png, 7);
		expect(inspectLogo(padded.subarray(7))?.height).toBe(20);
	});

	it("refuses what is not one of the three formats", () => {
		const gif = new TextEncoder().encode("GIF89a\x01\x00\x01\x00");
		for (const bytes of [textFile(), svgFile(), gif, new Uint8Array()]) {
			expect(inspectLogo(bytes)).toBeNull();
		}
	});

	it("refuses a signature with nothing behind it", () => {
		expect(inspectLogo(pngImage(64, 32).subarray(0, 12))).toBeNull();
		expect(inspectLogo(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBeNull();
		expect(inspectLogo(webpHeader(64, 32).subarray(0, 16))).toBeNull();
	});

	it("refuses a header that says zero pixels", () => {
		expect(inspectLogo(pngImage(0, 32))).toBeNull();
		expect(inspectLogo(jpegHeader(10, 0))).toBeNull();
	});

	it("does not run past the end of a JPEG whose segment length lies", () => {
		const lying = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0xff, 0xff, 0, 0, 0, 0, 0]);
		expect(inspectLogo(lying)).toBeNull();
	});
});

describe("checkLogo", () => {
	it("accepts an image within the limits", () => {
		expect(checkLogo(pngImage(MAX_LOGO_SIDE, 1))).toEqual({
			image: { contentType: "image/png", width: MAX_LOGO_SIDE, height: 1 },
		});
	});

	it("refuses more than 1 MB before looking at the content", () => {
		const heavy = new Uint8Array(MAX_LOGO_BYTES + 1);
		heavy.set(pngImage(8, 8));
		expect(checkLogo(heavy)).toEqual({ problem: LOGO_TOO_HEAVY });
		expect("image" in checkLogo(heavy.subarray(0, MAX_LOGO_BYTES))).toBe(true);
	});

	it("refuses a text file and an SVG, whatever they are called", () => {
		expect(checkLogo(textFile())).toEqual({ problem: LOGO_NOT_AN_IMAGE });
		expect(checkLogo(svgFile())).toEqual({ problem: LOGO_NOT_AN_IMAGE });
	});

	it("refuses a side above the limit", () => {
		expect(checkLogo(jpegHeader(MAX_LOGO_SIDE + 1, 10))).toEqual({
			problem: LOGO_TOO_WIDE,
		});
		expect(checkLogo(webpHeader(10, MAX_LOGO_SIDE + 1))).toEqual({
			problem: LOGO_TOO_WIDE,
		});
	});
});

describe("fitWithin", () => {
	it("shrinks the longest side to the limit, keeping the proportion", () => {
		expect(fitWithin({ width: 2000, height: 1000 }, 512)).toEqual({
			width: 512,
			height: 256,
		});
		expect(fitWithin({ width: 300, height: 1200 }, 512)).toEqual({
			width: 128,
			height: 512,
		});
	});

	it("never enlarges and never reaches zero", () => {
		expect(fitWithin({ width: 100, height: 40 }, 512)).toEqual({
			width: 100,
			height: 40,
		});
		expect(fitWithin({ width: 5000, height: 1 }, 512).height).toBe(1);
	});
});
