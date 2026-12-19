import type { ReactNode } from "react";

/** Shown in place of a list that has nothing to show. */
export function EmptyState({
	title,
	children,
}: {
	title: string;
	/** Hint or action. */
	children?: ReactNode;
}) {
	return (
		<div className="rounded-lg border border-dashed p-6 text-center">
			<p className="text-sm font-medium">{title}</p>
			{children ? (
				<div className="mt-2 text-sm text-muted-foreground">{children}</div>
			) : null}
		</div>
	);
}
