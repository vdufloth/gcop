import { type RefObject, useEffect, useState } from "react";

/** What may be left below without being worth a word: the area's own foot. */
const PADDING = 20;

/**
 * Whether an area that scrolls has something below what is in sight; a few
 * pixels of padding do not count.
 *
 * Example: `const hasMore = useMoreBelow(area)` with `<div ref={area}>` around it.
 */
export function useMoreBelow(area: RefObject<HTMLElement | null>): boolean {
	const [hasMore, setHasMore] = useState(false);
	useEffect(() => {
		const element = area.current;
		if (!element) return;
		const measure = () =>
			setHasMore(
				element.scrollHeight - element.clientHeight - element.scrollTop > PADDING,
			);
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		for (const child of element.children) observer.observe(child);
		element.addEventListener("scroll", measure, { passive: true });
		return () => {
			observer.disconnect();
			element.removeEventListener("scroll", measure);
		};
	}, [area]);
	return hasMore;
}
