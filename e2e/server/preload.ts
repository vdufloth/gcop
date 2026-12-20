/*
 * Loaded with `node --import` into the server under test, and only there: the
 * shipped app knows nothing about this file, so no environment variable can
 * switch it on in production.
 *
 * It does two things before any app code runs:
 *
 * 1. refuses to go on unless DATABASE_URL points inside the suite's temporary
 *    directory (the guard against opening a real database);
 * 2. shifts the process clock so that "now" starts at GCOP_E2E_NOW and runs
 *    from there. Every "today" of the app comes from `new Date()`, so follow-up
 *    groups, the current month and the year totals are the same in every run.
 */
import { assertSuiteDatabase } from "../support/suite-env.ts";

try {
	assertSuiteDatabase(process.env.DATABASE_URL, process.env.GCOP_E2E_DIR);
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
	process.exit(1);
}

const startsAt = new Date(process.env.GCOP_E2E_NOW ?? "").getTime();
if (Number.isNaN(startsAt)) {
	console.error(
		`Invalid GCOP_E2E_NOW "${process.env.GCOP_E2E_NOW}"; expected an ISO instant such as 2027-03-15T15:00:00.000Z.`,
	);
	process.exit(1);
}

// Only `new Date()` and `Date.now()` are shifted. `Date()` called without `new`
// throws on a class; nothing in the app or its dependencies' server paths calls it.
const RealDate = Date;
const offset = startsAt - RealDate.now();

class ShiftedDate extends RealDate {
	constructor(...args: unknown[]) {
		if (args.length === 0) super(RealDate.now() + offset);
		else super(...(args as ConstructorParameters<typeof RealDate>));
	}

	static now(): number {
		return RealDate.now() + offset;
	}
}

globalThis.Date = ShiftedDate as DateConstructor;
