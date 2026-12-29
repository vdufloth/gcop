import { Link, type LinkProps } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { useBackTo } from "./use-back-to.ts";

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
	return (
		<Link
			{...link}
			onClick={useBackTo(link, accepts)}
			// `back-link`: a finger's height on touch screens (styles.css).
			className="back-link mb-3 inline-flex max-w-full items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
		>
			<ArrowLeft aria-hidden="true" className="size-4 shrink-0" />
			<span className="min-w-0 wrap-anywhere">{children}</span>
		</Link>
	);
}
