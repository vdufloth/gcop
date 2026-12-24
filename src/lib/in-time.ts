/** How long a save may take before the screen gives up on it and says so. */
export const SAVE_TIMEOUT_MS = 20_000;

/**
 * The result of `work`, or "timeout" when it takes too long: a request that
 * never answers (network gone, session ended) must not hold a screen forever.
 *
 * Example: `if ((await inTime(save())) === "timeout") showFailure()`.
 */
export function inTime<T>(work: Promise<T>): Promise<T | "timeout"> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const limit = new Promise<"timeout">((resolve) => {
		timer = setTimeout(() => resolve("timeout"), SAVE_TIMEOUT_MS);
	});
	return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}
