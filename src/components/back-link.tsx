import { Link, type LinkProps } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

/**
 * "Back to the list" link shown above the title of a detail or form page.
 *
 * Example: `<BackLink to="/$clinic/pacientes" params={{ clinic }}>Pacientes</BackLink>`.
 */
export function BackLink({
	children,
	...link
}: Pick<LinkProps, "to" | "params" | "search"> & { children: ReactNode }) {
	return (
		<Link
			{...link}
			className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
		>
			<ArrowLeft aria-hidden="true" className="size-4" />
			{children}
		</Link>
	);
}
