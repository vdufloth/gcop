import { describe, expect, it } from "vitest";
import { type ShareDevice, shareOrCopy } from "./share-text.ts";

/** A device that records what was shared or copied, or fails as told. */
class FakeDevice implements ShareDevice {
	readonly shared: string[] = [];
	readonly copied: string[] = [];
	share?: ShareDevice["share"];
	clipboard?: ShareDevice["clipboard"];

	constructor(options: {
		share?: "ok" | "cancel" | "refuse";
		clipboard?: "ok" | "refuse";
	}) {
		if (options.share)
			this.share = (shared) => this.onShare(options.share, shared.text);
		if (options.clipboard) {
			this.clipboard = { writeText: (text) => this.onCopy(options.clipboard, text) };
		}
	}

	private async onShare(mode: string | undefined, text: string): Promise<void> {
		if (mode === "cancel")
			throw Object.assign(new Error("closed"), { name: "AbortError" });
		if (mode === "refuse") throw new Error("not allowed");
		this.shared.push(text);
	}

	private async onCopy(mode: string | undefined, text: string): Promise<void> {
		if (mode === "refuse") throw new Error("blocked");
		this.copied.push(text);
	}
}

const shared = { title: "Repasse", text: "Total a receber: R$ 1,00" };

describe("shareOrCopy", () => {
	it("shares where the device can", async () => {
		const device = new FakeDevice({ share: "ok", clipboard: "ok" });
		expect(await shareOrCopy(device, shared)).toBe("shared");
		expect(device.shared).toEqual([shared.text]);
		expect(device.copied).toEqual([]);
	});

	it("copies where there is no share sheet, or it refuses", async () => {
		const without = new FakeDevice({ clipboard: "ok" });
		expect(await shareOrCopy(without, shared)).toBe("copied");
		const refusing = new FakeDevice({ share: "refuse", clipboard: "ok" });
		expect(await shareOrCopy(refusing, shared)).toBe("copied");
		expect(refusing.copied).toEqual([shared.text]);
	});

	it("takes a closed share sheet as a choice, not as a failure", async () => {
		const device = new FakeDevice({ share: "cancel", clipboard: "ok" });
		expect(await shareOrCopy(device, shared)).toBe("cancelled");
		expect(device.copied).toEqual([]);
	});

	it("fails when it can neither share nor copy", async () => {
		expect(await shareOrCopy(new FakeDevice({}), shared)).toBe("failed");
		expect(await shareOrCopy(new FakeDevice({ clipboard: "refuse" }), shared)).toBe(
			"failed",
		);
	});
});
