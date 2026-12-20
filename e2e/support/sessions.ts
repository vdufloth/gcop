import { join } from "node:path";
import { suiteDirectory } from "./suite-env.ts";

/*
 * Signed-in sessions saved by specs/auth.setup.ts and reused by every spec:
 * signing in is limited to 10 attempts a minute, so the suite does it once per
 * user. They live in the suite's temporary directory, never in the repository.
 *
 * A spec must never sign out of, or change the password of, a shared session:
 * that ends it for every other spec. Sign in again for those flows.
 */

const directory = join(suiteDirectory(), "sessions");

/** The main user: member of "exemplo" and of the workshop clinics. */
export const MAIN_STATE = join(directory, "main.json");
/** The other user: member of "outra" only. */
export const OTHER_STATE = join(directory, "other.json");
/** No session at all. */
export const SIGNED_OUT = { cookies: [], origins: [] };
