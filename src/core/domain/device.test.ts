import { describe, expect, it } from "vitest";
import { describeDevice, UNKNOWN_DEVICE } from "./device.ts";

const WEBKIT = "AppleWebKit/605.1.15 (KHTML, like Gecko)";
const BLINK = "AppleWebKit/537.36 (KHTML, like Gecko)";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64)";
const ANDROID = "Mozilla/5.0 (Linux; Android 10; K)";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X)";

describe("describeDevice", () => {
	it.each([
		[`${WINDOWS} ${BLINK} Chrome/140.0.0.0 Safari/537.36`, "Chrome no Windows"],
		[
			`${WINDOWS} ${BLINK} Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0`,
			"Edge no Windows",
		],
		[
			`${WINDOWS} ${BLINK} Chrome/140.0.0.0 Safari/537.36 OPR/120.0.0.0`,
			"Opera no Windows",
		],
		[
			"Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0",
			"Firefox no Linux",
		],
		[`${ANDROID} ${BLINK} Chrome/140.0.0.0 Mobile Safari/537.36`, "Chrome no Android"],
		[
			`${ANDROID} ${BLINK} SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36`,
			"Samsung Internet no Android",
		],
		[`${IPHONE} ${WEBKIT} Version/18.5 Mobile/15E148 Safari/604.1`, "Safari no iPhone"],
		[
			`${IPHONE} ${WEBKIT} CriOS/140.0.0.0 Mobile/15E148 Safari/604.1`,
			"Chrome no iPhone",
		],
		[`${MAC} ${BLINK} Chrome/140.0.0.0 Safari/537.36`, "Chrome no Mac"],
		[
			"Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) Chrome/140.0.0.0",
			"Chrome no Chromebook",
		],
	])("%s → %s", (userAgent, said) => {
		expect(describeDevice(userAgent)).toBe(said);
	});

	it("does not take an iPad, which says it is a Mac, for one", () => {
		expect(describeDevice(`${MAC} ${WEBKIT} CriOS/140.0.0.0 Safari/604.1`)).toBe(
			"Chrome no iPad",
		);
		// Safari says exactly the same on both.
		expect(describeDevice(`${MAC} ${WEBKIT} Version/18.5 Safari/605.1.15`)).toBe(
			"Safari no Mac ou iPad",
		);
	});

	it("says what it knows, and never repeats what was sent", () => {
		expect(describeDevice(`${IPHONE} ${WEBKIT} Mobile/15E148`)).toBe("iPhone");
		expect(describeDevice(null)).toBe(UNKNOWN_DEVICE);
		expect(describeDevice("")).toBe(UNKNOWN_DEVICE);
		expect(describeDevice("<b>curl</b>/8.0")).toBe(UNKNOWN_DEVICE);
		expect(describeDevice("x".repeat(100_000))).toBe(UNKNOWN_DEVICE);
	});
});
