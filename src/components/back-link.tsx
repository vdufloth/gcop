import { Link, type LinkProps, useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import type { MouseEvent, ReactNode } from "react";
import { stepsBackTo } from "../lib/app-trail.ts";
import { isPlainClick } from "../lib/plain-click.ts";

/**
 * "Back to the list" link shown above the title of a detail or form page.
 * When that list is the screen the person came from, it goes back to it, as it
 * was left (rows, search, filters, scroll); otherwise, and in a new tab, it is
 * a link like any other. `accepts`: for a text that names one place among those
 * of the same path (a year, a tab), whether the one before is it.
 *
 * Example: `<BackLink to="/$clinic/pacientes" params={{ clinic }}>Pacientes</BackLink>`.
 */
export function BackLink({
	children,
	accepts,
	...link
}: Pick<LinkProps, "to" | "params" | "search"> & {
	accepts?: (search: URLSearchParams) => boolean;
	children: ReactNode;
}) {
	const router = useRouter();

	function goBack(event: MouseEvent) {
		if (!isPlainClick(event)) return;
		const steps = stepsBackTo(router.buildLocation(link).pathname, accepts);
		if (steps === 0) return;
		event.preventDefault();
		router.history.go(-steps);
	}

	return (
		<Link
			{...link}
			onClick={goBack}
			className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
		>
			<ArrowLeft aria-hidden="true" className="size-4" />
			{children}
		</Link>
	);
}
