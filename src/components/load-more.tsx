import { useEffect, useRef } from "react";
import { Button } from "./ui/button.tsx";

/** How far below the window the end of a list starts the next step: before it shows. */
const AHEAD = "0px 0px 600px 0px";

/**
 * The end of a list that grows as it is scrolled: when this comes near the
 * window, `onLoadMore` runs (an `IntersectionObserver`), and the "Mostrar
 * mais" button does the same for the keyboard, for screen readers and where
 * the observer is missing. `shownText` says how much is on screen. `busy`
 * (a page being fetched) makes both wait.
 *
 * Render it only while there is more. Each new `shownText` watches again, so
 * the list keeps growing while its end stays in view.
 *
 * Example: `{rows.hasMore ? <LoadMore shownText="Mostrando 50 de 120 atendimentos."
 * onLoadMore={rows.showMore} /> : null}`.
 */
export function LoadMore({
	shownText,
	onLoadMore,
	busy = false,
}: {
	shownText: string;
	onLoadMore: () => void;
	busy?: boolean;
}) {
	const end = useRef<HTMLDivElement>(null);
	const latest = useRef({ onLoadMore, busy });
	latest.current = { onLoadMore, busy };

	// biome-ignore lint/correctness/useExhaustiveDependencies: a new `shownText` (more rows on screen) must watch again, so an end still in view loads the next step.
	useEffect(() => {
		const node = end.current;
		if (!node || typeof IntersectionObserver === "undefined") return;
		const observer = new IntersectionObserver(
			(changes) => {
				const near = changes.some((change) => change.isIntersecting);
				if (near && !latest.current.busy) latest.current.onLoadMore();
			},
			{ rootMargin: AHEAD },
		);
		observer.observe(node);
		return () => observer.disconnect();
	}, [shownText]);

	return (
		<div ref={end} className="flex flex-col items-center gap-2 py-2 print:hidden">
			{/* Read out as it changes: a screen reader hears that more rows came in. */}
			<p aria-live="polite" className="text-sm text-muted-foreground">
				{shownText}
			</p>
			<Button
				type="button"
				variant="outline"
				disabled={busy}
				onClick={() => {
					if (!latest.current.busy) onLoadMore();
				}}
			>
				Mostrar mais
			</Button>
		</div>
	);
}
