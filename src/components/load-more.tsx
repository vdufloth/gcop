import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { focusRowAfter, lastRowBefore } from "../lib/keep-place.ts";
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
	className = "",
}: {
	shownText: string;
	onLoadMore: () => void;
	busy?: boolean;
	/** For a list that is folded at some width; hidden, it asks for nothing. */
	className?: string;
}) {
	const end = useRef<HTMLDivElement>(null);
	const latest = useRef({ onLoadMore, busy });
	latest.current = { onLoadMore, busy };
	/** The last row when more were asked for: the new ones come after it. */
	const lastRow = useRef<HTMLElement | undefined>(undefined);

	const load = useCallback(() => {
		if (latest.current.busy) return;
		if (end.current) lastRow.current = lastRowBefore(end.current);
		latest.current.onLoadMore();
	}, []);

	// The last step takes the button away, maybe with the focus on it: the new
	// rows are what comes next. Runs before the button leaves the page.
	useLayoutEffect(() => {
		const node = end.current;
		return () => {
			if (!node?.contains(document.activeElement) || !lastRow.current) return;
			focusRowAfter(lastRow.current);
		};
	}, []);

	// biome-ignore lint/correctness/useExhaustiveDependencies: a new `shownText` (more rows on screen) must watch again, so an end still in view loads the next step.
	useEffect(() => {
		const node = end.current;
		if (!node || typeof IntersectionObserver === "undefined") return;
		const observer = new IntersectionObserver(
			(changes) => {
				const near = changes.some((change) => change.isIntersecting);
				if (near) load();
			},
			{ rootMargin: AHEAD },
		);
		observer.observe(node);
		return () => observer.disconnect();
	}, [shownText]);

	return (
		<div
			ref={end}
			className={`flex flex-col items-center gap-2 py-2 print:hidden ${className}`}
		>
			{/* Read out as it changes: a screen reader hears that more rows came in. */}
			<p aria-live="polite" className="text-sm text-muted-foreground">
				{shownText}
			</p>
			<Button
				type="button"
				variant="outline"
				// Not `disabled`: it would drop the focus, which is on it.
				aria-disabled={busy}
				className="aria-disabled:opacity-50"
				onClick={load}
			>
				Mostrar mais
			</Button>
		</div>
	);
}
