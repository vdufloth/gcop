import { useRef, useState } from "react";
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

const SEARCH_FAILED = "Não foi possível buscar. Tente de novo.";

const FIRST_CRITERIA: PatientCriteria = { query: "", includeInactive: false };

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
 * The patient list of the registry screen, a page at a time. The name being
 * searched stays in the page and travels in the body of a POST: it never goes
 * to the address, where it would end up in the browser's history and in
 * access logs.
 *
 * `initial` is what the page loaded (the first page of active patients, no
 * search); `search` starts a new list, `loadMore` appends the next page, and
 * `refresh` runs the current search again from its first page after a change.
 * A cursor travels with the search it came from: `loadMore` waits while a
 * search is on its way (or a page already is), and a page that arrives after
 * a newer search answered is dropped.
 *
 * Example: `const patients = usePatientSearch(clinic, loaded);` then
 * `patients.search({ query: "ana" })` and `patients.loadMore()`.
 */
export function usePatientSearch(clinic: string, initial: Found) {
	/** What the controls show: the last search asked, answered or not. */
	const [criteria, setCriteria] = useState<PatientCriteria>(FIRST_CRITERIA);
	/** Null until the first search or page: the list is then what the page loaded. */
	const [listed, setListed] = useState<Listed | null>(null);
	const shown: Listed = listed ?? { ...initial, criteria: FIRST_CRITERIA };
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
		setCriteria(next);
		try {
			const answer = await findPatients({ data: { clinicSlug: clinic, input: next } });
			if (requests.current !== request) return;
			setListed({ ...answer, criteria: next });
			setFailure(null);
		} catch (error) {
			if (requests.current === request) setFailure(failureOf(error));
		} finally {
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

	return {
		criteria,
		failure,
		/** The search failed: what is on screen answers another one, and must go. */
		isOutdated: failure !== null && shown.criteria !== criteria,
		loadingMore,
		patients: shown.patients,
		hasMore: shown.hasMore,
		search: (changes: Partial<PatientCriteria>) => run({ ...criteria, ...changes }),
		refresh: () => run(criteria),
		loadMore,
	};
}
