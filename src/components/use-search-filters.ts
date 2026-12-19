import { useRef, useState } from "react";

/**
 * Filters kept in the URL that answer at once. The URL only changes when the
 * new list has loaded, so a control bound to it would snap back while loading
 * and two quick clicks would both start from the same old value. This keeps
 * the value being loaded (`shown`) and applies every change on top of it.
 *
 * `go` navigates to the given search and resolves when the screen has loaded.
 *
 * Example: `const { shown, show } = useSearchFilters(search, (next) =>
 * navigate({ to: ".", search: next, replace: true }))`, then
 * `show({ month: addMonths(shown.month, 1) })`.
 */
export function useSearchFilters<Search extends object>(
	search: Search,
	go: (next: Search) => Promise<unknown>,
): { shown: Search; show: (changes: Partial<Search>) => void } {
	const [pending, setPending] = useState<Search | null>(null);
	/** The latest value asked for, even before React rendered it. */
	const latest = useRef<Search | null>(null);
	const requests = useRef(0);

	function show(changes: Partial<Search>) {
		const next = { ...(latest.current ?? search), ...changes };
		latest.current = next;
		setPending(next);
		requests.current += 1;
		const request = requests.current;
		const settle = () => {
			// Only the last request clears: the earlier ones were superseded.
			if (requests.current !== request) return;
			latest.current = null;
			setPending(null);
		};
		go(next).then(settle, settle);
	}

	return { shown: pending ?? search, show };
}
