import { useRef, useState } from "react";
import { findPatients } from "../../../server/patients.functions.ts";

type Found = Awaited<ReturnType<typeof findPatients>>;

export interface PatientCriteria {
	query: string;
	includeInactive: boolean;
}

/**
 * The patient list of the registry screen. The name being searched stays in
 * the page and travels in the body of a POST: it never goes to the address,
 * where it would end up in the browser's history and in access logs.
 *
 * `initial` is what the page loaded (active patients, no search); `search`
 * replaces it, and `refresh` runs the current search again after a change.
 *
 * Example: `const patients = usePatientSearch(clinic, loaded);` then
 * `patients.search({ query: "ana" })`.
 */
export function usePatientSearch(clinic: string, initial: Found) {
	const [criteria, setCriteria] = useState<PatientCriteria>({
		query: "",
		includeInactive: false,
	});
	const [found, setFound] = useState<Found | null>(null);
	const [failed, setFailed] = useState(false);
	/** Answers of superseded searches are dropped. */
	const requests = useRef(0);

	async function run(next: PatientCriteria) {
		requests.current += 1;
		const request = requests.current;
		setCriteria(next);
		try {
			const answer = await findPatients({ data: { clinicSlug: clinic, input: next } });
			if (requests.current !== request) return;
			setFound(answer);
			setFailed(false);
		} catch {
			if (requests.current === request) setFailed(true);
		}
	}

	return {
		criteria,
		failed,
		...(found ?? initial),
		search: (changes: Partial<PatientCriteria>) => run({ ...criteria, ...changes }),
		refresh: () => run(criteria),
	};
}
