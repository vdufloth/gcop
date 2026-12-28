import { useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { searchKey } from "../../../core/domain/text.ts";
import type {
	DoneFollowUps,
	FollowUpBoard,
} from "../../../core/use-cases/follow-ups.ts";
import {
	type EntryLocation,
	entryOf,
	rememberAt,
	rememberedAt,
} from "../../../lib/entry-memory.ts";
import { grownTo } from "../../../lib/more-pages.ts";
import { holdBusy } from "../../../lib/screen-busy.ts";
import {
	failureText,
	SESSION_ENDED_SEARCHING,
	signInUnlessDeclined,
} from "../../../lib/session-gate.ts";
import {
	findDoneFollowUps,
	getFollowUps,
} from "../../../server/follow-ups.functions.ts";
import { signInFetch } from "../../../server/sign-in-fetch.ts";

/** Asks for one page of the closed follow-ups. */
type Find = (input: {
	query: string;
	after?: DoneFollowUps["nextCursor"];
}) => Promise<DoneFollowUps>;

/** What is on the screen of the closed ones, to be asked for again. */
interface Shown {
	query: string;
	count: number;
}

/** The slot of `lib/entry-memory.ts`: in the page's memory only, for the name in it. */
const SHOWN = "done-follow-ups";
/** How long typing must pause before the search runs. */
const SEARCH_DELAY_MS = 300;
const SEARCH_FAILED = "Não foi possível buscar nos concluídos. Tente de novo.";

const failureOf = (error: unknown) =>
	failureText(error, SEARCH_FAILED, SESSION_ENDED_SEARCHING);

/**
 * The list with the page that comes after it. A follow-up changed meanwhile may
 * come again in it: it stays where it was.
 */
export function withNextPage(list: DoneFollowUps, page: DoneFollowUps): DoneFollowUps {
	const listed = new Set(list.followUps.map((followUp) => followUp.id));
	return {
		...page,
		query: list.query,
		followUps: [
			...list.followUps,
			...page.followUps.filter((followUp) => !listed.has(followUp.id)),
		],
	};
}

/**
 * The closed follow-ups again, by the same name and with as many pages as there
 * were. `ofAll`: the first page without a name, which the board brings; it is
 * not asked for twice.
 */
export async function doneAsShown(
	find: Find,
	{ query, count }: Shown,
	ofAll: Promise<DoneFollowUps>,
): Promise<DoneFollowUps> {
	const first = await (query === "" ? ofAll : find({ query }));
	return grownTo(first, {
		isEnough: (list) => list.followUps.length >= count,
		more: async (list) =>
			withNextPage(list, await find({ query, after: list.nextCursor })),
	});
}

/**
 * The follow-up board for the loader: with the closed ones as this history
 * entry shows them, so that "back" and a change to one of them find the same
 * search and the same rows.
 */
export async function loadBoard(
	clinic: string,
	location: EntryLocation,
): Promise<FollowUpBoard> {
	const board = getFollowUps({ data: { clinicSlug: clinic } });
	const shown = rememberedAt(entryOf(location), SHOWN) as Shown | undefined;
	if (!shown) return board;
	const find: Find = (input) =>
		findDoneFollowUps({ data: { clinicSlug: clinic, input } });
	const [loaded, done] = await Promise.all([
		board,
		doneAsShown(
			find,
			shown,
			board.then((all) => all.done),
		),
	]);
	return { ...loaded, done };
}

/**
 * Keeps what is shown for the entry being loaded, right before its loader runs
 * (`loadBoard`): this same one, being reloaded after a change, or another tab
 * of the screen, which goes on with the same name.
 */
function useShownForLoader(shown: Shown): void {
	const router = useRouter();
	const latest = useRef(shown);
	latest.current = shown;
	useEffect(
		() =>
			router.subscribe("onBeforeLoad", ({ fromLocation, toLocation }) => {
				if (!fromLocation) return;
				rememberAt(entryOf(fromLocation), SHOWN, latest.current);
				if (fromLocation.pathname !== toLocation.pathname) return;
				const next = entryOf(toLocation);
				if (rememberedAt(next, SHOWN) === undefined) {
					rememberAt(next, SHOWN, latest.current);
				}
			}),
		[router],
	);
}

/**
 * The closed follow-ups of the board, searched by `name` on the server a
 * moment after the typing stops (the ones not loaded yet are found too) and
 * loaded a page at a time. The name travels in the body of a POST and stays in the page.
 *
 * While the answer is on its way (`isAnswered` false), the list is still of
 * the search before: the screen narrows it by the name itself.
 *
 * Example: `const done = useDoneFollowUps(clinic, board, name)`.
 */
export function useDoneFollowUps(clinic: string, board: FollowUpBoard, name: string) {
	/** What was asked for since `board` was loaded; another board starts over. */
	const [asked, setAsked] = useState<{ board: FollowUpBoard; list: DoneFollowUps }>();
	const list = asked?.board === board ? asked.list : board.done;
	const [failure, setFailure] = useState<string | null>(null);
	const [loadingMore, setLoadingMore] = useState(false);
	/** Grows with each "Tentar de novo". */
	const [retries, setRetries] = useState(0);
	const answeredRetries = useRef(0);
	const query = name.trim();
	const wanted = searchKey(query);
	const isAnswered = searchKey(list.query) === wanted;
	/** The list on the screen, for an answer to know whether it is still that one. */
	const current = useRef(list);
	current.current = list;
	useShownForLoader({ query, count: isAnswered ? list.followUps.length : 0 });

	const find = (input: Parameters<Find>[0], isAskedByPerson: boolean) =>
		findDoneFollowUps({
			data: { clinicSlug: clinic, input },
			// What the page sends by itself does not insist on signing in again.
			...(isAskedByPerson
				? {}
				: { fetch: signInFetch({ signIn: signInUnlessDeclined }) }),
		});

	// biome-ignore lint/correctness/useExhaustiveDependencies: `query` says the same as `wanted`, and `find` only changes with the clinic
	useEffect(() => {
		setFailure(null);
		if (isAnswered) return;
		let isCurrent = true;
		const isRetry = retries !== answeredRetries.current;
		answeredRetries.current = retries;
		const release = holdBusy();
		const timer = setTimeout(
			async () => {
				try {
					const found = await find({ query }, isRetry);
					if (isCurrent) setAsked({ board, list: found });
				} catch (error) {
					if (isCurrent) setFailure(failureOf(error));
				} finally {
					release();
				}
			},
			isRetry ? 0 : SEARCH_DELAY_MS,
		);
		return () => {
			isCurrent = false;
			clearTimeout(timer);
			release();
		};
	}, [board, wanted, isAnswered, retries]);

	async function loadMore() {
		if (loadingMore || !isAnswered || list.nextCursor === null) return;
		setLoadingMore(true);
		try {
			const after = list.nextCursor;
			const page = await find({ query: list.query, after }, false);
			if (current.current !== list) return;
			setAsked({ board, list: withNextPage(list, page) });
			setFailure(null);
		} catch (error) {
			if (current.current === list) setFailure(failureOf(error));
		} finally {
			setLoadingMore(false);
		}
	}

	return {
		followUps: list.followUps,
		/** Of the whole search; only once it answered. */
		total: list.total,
		isAnswered,
		hasMore: isAnswered && list.nextCursor !== null,
		loadMore,
		loadingMore,
		failure,
		retry: () => setRetries((count) => count + 1),
	};
}
