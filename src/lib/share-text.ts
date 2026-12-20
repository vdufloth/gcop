/** What became of a text handed to `shareOrCopy`. */
export type ShareOutcome = "shared" | "copied" | "cancelled" | "failed";

/** The parts of `navigator` sharing uses; both are missing in some browsers. */
export interface ShareDevice {
	share?: (shared: { title: string; text: string }) => Promise<void>;
	clipboard?: { writeText: (text: string) => Promise<void> };
}

function isCancel(error: unknown): boolean {
	return error instanceof Error && error.name === "AbortError";
}

async function copy(device: ShareDevice, text: string): Promise<ShareOutcome> {
	try {
		if (!device.clipboard) return "failed";
		await device.clipboard.writeText(text);
		return "copied";
	} catch {
		return "failed";
	}
}

/**
 * Hands a short text to the device's share sheet (WhatsApp, e-mail…); where
 * there is none, or it refuses, copies the text instead. Closing the sheet
 * without choosing is "cancelled", not a failure.
 *
 * Example: `await shareOrCopy(navigator, { title: "Repasse", text })` → `"shared"`.
 */
export async function shareOrCopy(
	device: ShareDevice,
	shared: { title: string; text: string },
): Promise<ShareOutcome> {
	if (!device.share) return copy(device, shared.text);
	try {
		await device.share(shared);
		return "shared";
	} catch (error) {
		return isCancel(error) ? "cancelled" : copy(device, shared.text);
	}
}
