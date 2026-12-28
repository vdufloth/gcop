import { useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
	createFilterMoves,
	type FilterMoves,
	type FilterMovesOptions,
	sameFields,
} from "../lib/filter-moves.ts";
import { watchRefusedMoves } from "../lib/refused-moves.ts";
import { holdBusy } from "../lib/screen-busy.ts";

type Router = ReturnType<typeof useRouter>;

/**
 * Filters kept in the URL that answer at once. The URL only changes when the
 * new list has loaded, so a control bound to it would snap back while loading
 * and two quick clicks would both start from the same old value. This keeps
 * the value being loaded (`shown`) and applies every change on top of it.
 *
 * `go` navigates to the given search, adding or replacing the history entry as
 * it is told, and resolves when the screen has loaded. `steps` is where a
 * screen says, once, which changes "back" undoes (the month, the year, a
 * patient's tab); all the others replace the entry. Quick changes in a row load
 * once and are one step (lib/filter-moves.ts). `isSame` is for a screen whose
 * search says the same thing in more than one way.
 *
 * Example: `const { shown, show } = useSearchFilters(search, (next, how) =>
 * navigate({ to: ".", search: next, ...how }), { steps: ["month"] })`, then
 * `show({ month: addMonths(shown.month, 1) })`.
 */
export function useSearchFilters<Search extends object>(
	search: Search,
	go: (next: Search, how: { replace: boolean }) => Promise<unknown>,
	{
		steps = [],
		isSame = sameFields,
	}: Partial<Pick<FilterMovesOptions<Search>, "steps" | "isSame">> = {},
): { shown: Search; show: (changes: Partial<Search>) => void } {
	const router = useRouter();
	const [pending, setPending] = useState<Search | null>(null);
	/** The move of this hook the history has not announced yet; 0 when none. */
	const own = useRef(0);
	const moved = useRef(0);
	const latest = useRef({ go, isSame });
	latest.current = { go, isSame };
	const created = useRef<FilterMoves<Search> | null>(null);
	created.current ??= createFilterMoves<Search>({
		steps,
		isSame: (one, other) => latest.current.isSame(one, other),
		onPending: setPending,
		go: async (next, how) => {
			moved.current += 1;
			const move = moved.current;
			own.current = move;
			try {
				if (how === "back") await goBack(router);
				else await latest.current.go(next, { replace: how === "replace" });
			} finally {
				if (own.current === move) own.current = 0;
			}
		},
	});
	const moves = created.current;

	// The browser's "back", a link, "Ver o mês": the address is another one, and
	// what was being asked for here must not come after it.
	useEffect(() => {
		const stop = router.history.subscribe(() => {
			if (own.current === 0) moves.forget();
			own.current = 0;
		});
		// Nor does a refused navigation ever answer: the screen stays, and is not loading.
		const stopRefused = watchRefusedMoves(() => {
			own.current = 0;
			moves.forget();
		});
		return () => {
			stop();
			stopRefused();
			moves.forget();
		};
	}, [router, moves]);

	// From the change on, not from the request: the control already says one
	// thing and the numbers another.
	const isWaiting = pending !== null;
	useEffect(() => (isWaiting ? holdBusy() : undefined), [isWaiting]);

	return { shown: pending ?? search, show: (changes) => moves.show(search, changes) };
}

/** Goes back one entry; settles when that screen has loaded. */
function goBack(router: Router): Promise<void> {
	return new Promise((resolve) => {
		const stop = router.subscribe("onResolved", () => {
			stop();
			resolve();
		});
		router.history.back();
	});
}
