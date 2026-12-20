import { describe, expect, it } from "vitest";
import { type InstallSituation, installOfferFor } from "./web-app.ts";

const ANDROID_CHROME =
	"Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";
const IPHONE_SAFARI =
	"Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const MAC_SAFARI =
	"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15";

function situation(changes: Partial<InstallSituation>): InstallSituation {
	return {
		standalone: false,
		canPrompt: false,
		userAgent: ANDROID_CHROME,
		platform: "Linux armv8l",
		maxTouchPoints: 5,
		...changes,
	};
}

describe("installOfferFor", () => {
	it("offers the button when the browser handed over its prompt", () => {
		expect(installOfferFor(situation({ canPrompt: true }))).toBe("prompt");
	});

	it("offers nothing on Android before the browser hands over its prompt", () => {
		expect(installOfferFor(situation({}))).toBe("none");
	});

	it("shows the share-menu steps on an iPhone", () => {
		const iphone = situation({ userAgent: IPHONE_SAFARI, platform: "iPhone" });
		expect(installOfferFor(iphone)).toBe("ios-steps");
	});

	it("takes an iPad that presents itself as a Mac with touch for iOS", () => {
		const ipad = situation({ userAgent: MAC_SAFARI, platform: "MacIntel" });
		expect(installOfferFor(ipad)).toBe("ios-steps");
	});

	it("offers nothing on a Mac without touch", () => {
		const mac = situation({
			userAgent: MAC_SAFARI,
			platform: "MacIntel",
			maxTouchPoints: 0,
		});
		expect(installOfferFor(mac)).toBe("none");
	});

	it("offers nothing when already running installed", () => {
		const installed = situation({ standalone: true, canPrompt: true });
		expect(installOfferFor(installed)).toBe("none");
		const iphone = situation({ standalone: true, userAgent: IPHONE_SAFARI });
		expect(installOfferFor(iphone)).toBe("none");
	});
});
