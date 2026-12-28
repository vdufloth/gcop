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
	id,
	children,
}: {
	title: string;
	note?: ReactNode;
	level?: 2 | 3;
	/** For something else on the screen to lead here (`goToSection`). */
	id?: string;
	children: ReactNode;
}) {
	const Heading = level === 2 ? "h2" : "h3";
	return (
		<section
			id={id}
			tabIndex={id ? -1 : undefined}
			aria-label={title}
			className="flex scroll-mt-4 flex-col gap-2 outline-none"
		>
			<div>
				<Heading className="font-medium">{title}</Heading>
				{note ? <p className="text-sm text-muted-foreground">{note}</p> : null}
			</div>
			{children}
		</section>
	);
}

/**
 * Takes the person and the focus to a `Section` with an `id`. By script: a hash
 * in the address would be a move of its own for "back".
 *
 * Example: `goToSection("notas")`.
 */
export function goToSection(id: string): void {
	const section = document.getElementById(id);
	section?.focus({ preventScroll: true });
	section?.scrollIntoView({ block: "start" });
}
