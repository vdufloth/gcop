import { type LinkProps, useRouter } from "@tanstack/react-router";
import type { MouseEvent } from "react";
import { stepsBackTo } from "../lib/app-trail.ts";
import { isPlainClick } from "../lib/plain-click.ts";

/**
 * The click of a link to the screen the person came from: it goes back to it,
 * as it was left, instead of opening it once more. From anywhere else, and in a
 * new tab, the link does what links do.
 *
 * Example: `<Link {...list} onClick={useBackTo(list)}>`.
 */
export function useBackTo(
	link: Pick<LinkProps, "to" | "params" | "search">,
	accepts?: (search: URLSearchParams) => boolean,
): (event: MouseEvent) => void {
	const router = useRouter();
	return (event) => {
		if (!isPlainClick(event)) return;
		const steps = stepsBackTo(router.buildLocation(link).pathname, accepts);
		if (steps === 0) return;
		event.preventDefault();
		router.history.go(-steps);
	};
}
