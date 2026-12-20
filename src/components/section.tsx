import type { ReactNode } from "react";

/**
 * A titled block of a screen: the heading, an optional line under it and the
 * content. `level` is the heading's rank in the page (2 under the page title,
 * 3 inside another section).
 *
 * Example: `<Section title="Resultado do mês">…</Section>`.
 */
export function Section({
	title,
	note,
	level = 2,
	children,
}: {
	title: string;
	note?: ReactNode;
	level?: 2 | 3;
	children: ReactNode;
}) {
	const Heading = level === 2 ? "h2" : "h3";
	return (
		<section aria-label={title} className="flex flex-col gap-2">
			<div>
				<Heading className="font-medium">{title}</Heading>
				{note ? <p className="text-sm text-muted-foreground">{note}</p> : null}
			</div>
			{children}
		</section>
	);
}
