import type { ReactNode } from "react";

/** Title of a screen, with an optional description and actions on the right. */
export function PageHeader({
	title,
	description,
	children,
}: {
	title: string;
	description?: ReactNode;
	/** Action buttons. */
	children?: ReactNode;
}) {
	return (
		<header className="mb-4 flex flex-wrap items-start justify-between gap-3">
			<div className="min-w-0">
				<h1 className="text-lg font-semibold">{title}</h1>
				{description ? (
					<p className="mt-1 text-sm text-muted-foreground">{description}</p>
				) : null}
			</div>
			{children ? <div className="flex min-w-0 flex-wrap gap-2">{children}</div> : null}
		</header>
	);
}
