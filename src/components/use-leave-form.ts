import { type LinkProps, useRouter } from "@tanstack/react-router";
import { stepsBackTo } from "../lib/app-trail.ts";

/**
 * Leaves a form page that was saved for the record's page, so that "back" does
 * not open the form again: over the form's entry when the record is what comes
 * before it (as it was left, tab and all), in its place otherwise. Resolves
 * when the screen is there. Also for a record that was deleted, whose page would
 * answer "not found": then `record` is its list.
 *
 * Example: `await leaveSaved({ to: "/$clinic/pacientes/$patientId", params })`.
 */
export function useLeaveSaved(): (
	record: Pick<LinkProps, "to" | "params" | "search">,
	options?: { ignoreBlocker?: boolean },
) => Promise<void> {
	const router = useRouter();
	return async (record, options = {}) => {
		const steps = stepsBackTo(router.buildLocation(record).pathname);
		if (steps === 0) return router.navigate({ ...record, ...options, replace: true });
		await new Promise<void>((resolve) => {
			const stop = router.subscribe("onResolved", () => {
				stop();
				resolve();
			});
			router.history.go(-steps, options);
		});
	};
}
