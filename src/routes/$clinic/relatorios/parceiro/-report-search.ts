import { monthFromSearch } from "../../../../components/month-search.ts";

/** The address of the partner report: ids and options only, never a name. */
export interface PartnerReportSearch {
	month?: string;
	/** A partner's id; absent: the overview of every partner. */
	partner?: string;
	/** "initials": patients appear as initials on the report. */
	names?: "initials";
}

/** Longest id a use case accepts (`recordId`). */
const MAX_ID_LENGTH = 64;

/**
 * Reads the report's address, dropping whatever is malformed.
 *
 * Example: `partnerReportSearch({ month: "2027-03", partner: "p1", names: "x" })`
 * → `{ month: "2027-03", partner: "p1", names: undefined }`.
 */
export function partnerReportSearch(
	search: Record<string, unknown>,
): PartnerReportSearch {
	const partner = typeof search.partner === "string" ? search.partner : "";
	return {
		month: monthFromSearch(search),
		partner: partner !== "" && partner.length <= MAX_ID_LENGTH ? partner : undefined,
		names: search.names === "initials" ? "initials" : undefined,
	};
}
