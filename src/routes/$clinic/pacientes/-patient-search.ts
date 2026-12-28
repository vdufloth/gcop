import { isRedirect } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useRememberOnLeave } from "../../../components/use-entry-memory.ts";
import {
	type EntryLocation,
	entryOf,
	rememberedAt,
} from "../../../lib/entry-memory.ts";
import { sameFields } from "../../../lib/filter-moves.ts";
import { holdBusy } from "../../../lib/screen-busy.ts";
import {
	failureText,
	SESSION_ENDED_SEARCHING,
	signInUnlessDeclined,
} from "../../../lib/session-gate.ts";
import { findPatients } from "../../../server/patients.functions.ts";
import { signInFetch } from "../../../server/sign-in-fetch.ts";

type Found = Awaited<ReturnType<typeof findPatients>>;

export interface PatientCriteria {
	query: string;
	includeInactive: boolean;
}

/** A list on screen with the search it answers: its cursor only makes sense with it. */
export interface Listed extends Found {
	criteria: PatientCriteria;
}

/** The list a screen opens with. */
export interface FirstList extends Listed {
	/** The one the person had left, found again by the browser's "back". */
	isRestored: boolean;
}

/** What is remembered of a list on leaving it; its patients are asked for again. */
interface LeftList {
	query: string;
	count: number;
}

/** The slot of `lib/entry-memory.ts`: in the page's memory only, for the name in it. */
const LEFT_LIST = "patients";

const SEARCH_FAILED = "Não foi possível buscar. Tente de novo.";

const failureOf = (error: unknown) =>
	failureText(error, SEARCH_FAILED, SESSION_ENDED_SEARCHING);

/**
 * Appends a page to the list it was asked for. When the list on screen is no
 * longer that one (a new search answered meanwhile), the page is dropped.
 */
export function appendPage(current: Listed, askedFor: Listed, page: Found): Listed {
	const same =
		current.criteria === askedFor.criteria &&
		current.nextCursor === askedFor.nextCursor;
	if (!same) return current;
	return {
		...page,
		criteria: current.criteria,
		patients: [...current.patients, ...page.patients],
	};
}

/**
 * The list the registry screen opens with: the first page of patients or, going
 * back to a list that was left, its search again with as many pages as it had,
 * so that the scroll position has the rows it was at. `find` asks for one page.
 *
 * Example: `await firstList(find, { includeInactive: false, left: undefined })`.
 */
export async function firstList(
	find: (input: PatientCriteria & { after?: string }) => Promise<Found>,
	{ includeInactive, left }: { includeInactive: boolean; left: LeftList | undefined },
): Promise<FirstList> {
	const criteria = { query: left?.query ?? "", includeInactive };
	let listed: Listed = { ...(await find(criteria)), criteria };
	while (listed.nextCursor !== null && listed.patients.length < (left?.count ?? 0)) {
		const page = await find({ ...criteria, after: listed.nextCursor }).catch(
			(error: unknown) => {
				// The session ended: that is not a page missing.
				if (isRedirect(error)) throw error;
				return null;
			},
		);
		// What came is shown, and "Mostrar mais" asks for the rest.
		if (page === null) break;
		listed = appendPage(listed, listed, page);
	}
	return { ...listed, isRestored: left !== undefined };
}

/** `firstList` for the loader of the screen, from the history entry being opened. */
export function loadFirstList(
	clinic: string,
	location: EntryLocation,
	includeInactive: boolean,
): Promise<FirstList> {
	return firstList((input) => findPatients({ data: { clinicSlug: clinic, input } }), {
		includeInactive,
		left: rememberedAt(entryOf(location), LEFT_LIST) as LeftList | undefined,
	});
}

/**
 * The patient list of the registry screen, a page at a time. The name being
 * searched stays in the page and travels in the body of a POST: it never goes
 * to the address, where it would end up in the browser's history and in
 * access logs.
 *
 * `initial` is what the page loaded (`loadFirstList`); `search` starts a new
 * list, `loadMore` appends the next page, and `refresh` runs the current search
 * again from its first page after a change.
 * A cursor travels with the search it came from: `loadMore` waits while a
 * search is on its way (or a page already is), and a page that arrives after
 * a newer search answered is dropped. "Mostrar inativos" is in the address
 * (`includeInactive`: the one shown), and an address that changes by itself ("back") is followed.
 *
 * Example: `const patients = usePatientSearch(clinic, loaded, false);` then
 * `patients.search({ query: "ana" })` and `patients.loadMore()`.
 */
export function usePatientSearch(
	clinic: string,
	initial: FirstList,
	includeInactive: boolean,
) {
	/** What the controls show: the last search asked, answered or not. */
	const [criteria, setCriteria] = useState<PatientCriteria>(initial.criteria);
	/**
	 * Null until the first search or page: the list is then what the page loaded.
	 * One found by "back" is kept: loading the page again brings another.
	 */
	const [listed, setListed] = useState<Listed | null>(
		initial.isRestored ? initial : null,
	);
	const shown: Listed = listed ?? initial;
	useRememberOnLeave(LEFT_LIST, {
		query: criteria.query,
		count: shown.patients.length,
	} satisfies LeftList);
	/** Why the last search did not answer, or null. */
	const [failure, setFailure] = useState<string | null>(null);
	const [loadingMore, setLoadingMore] = useState(false);
	/** Answers of superseded searches are dropped. */
	const requests = useRef(0);
	const searchOnItsWay = useRef(false);
	const pageOnItsWay = useRef(false);

	async function run(next: PatientCriteria) {
		requests.current += 1;
		const request = requests.current;
		searchOnItsWay.current = true;
		const release = holdBusy();
		setCriteria(next);
		try {
			const answer = await findPatients({ data: { clinicSlug: clinic, input: next } });
			if (requests.current !== request) return;
			setListed({ ...answer, criteria: next });
			setFailure(null);
		} catch (error) {
			if (requests.current === request) setFailure(failureOf(error));
		} finally {
			release();
			if (requests.current === request) searchOnItsWay.current = false;
		}
	}

	async function loadMore() {
		const askedFor = shown;
		if (searchOnItsWay.current || pageOnItsWay.current) return;
		if (askedFor.nextCursor === null) return;
		pageOnItsWay.current = true;
		setLoadingMore(true);
		const request = requests.current;
		try {
			const input = { ...askedFor.criteria, after: askedFor.nextCursor };
			// The end of the list asks by itself as it comes near.
			const page = await findPatients({
				data: { clinicSlug: clinic, input },
				fetch: signInFetch({ signIn: signInUnlessDeclined }),
			});
			setListed((current) => appendPage(current ?? askedFor, askedFor, page));
			if (requests.current === request) setFailure(null);
		} catch (error) {
			if (requests.current === request) setFailure(failureOf(error));
		} finally {
			pageOnItsWay.current = false;
			setLoadingMore(false);
		}
	}

	// biome-ignore lint/correctness/useExhaustiveDependencies: when the address changes, not when a search does
	useEffect(() => {
		if (criteria.includeInactive !== includeInactive) {
			void run({ ...criteria, includeInactive });
		}
	}, [includeInactive]);

	return {
		criteria,
		failure,
		/** The search failed: what is on screen answers another one, and must go. */
		isOutdated: failure !== null && !sameFields(shown.criteria, criteria),
		loadingMore,
		patients: shown.patients,
		hasMore: shown.hasMore,
		search: (changes: Partial<PatientCriteria>) => run({ ...criteria, ...changes }),
		refresh: () => run(criteria),
		loadMore,
	};
}
