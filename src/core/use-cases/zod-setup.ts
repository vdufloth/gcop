import { z } from "zod";
import { pt } from "zod/locales";

/*
 * Zod's global settings, imported (for its effect) by every module of `src`
 * that builds a schema, directly or through `shared.ts`, before it builds one: an ES module runs its imports
 * first, so the settings are in place whatever order the bundle loads
 * modules in. `zod-setup.test.ts` fails if a module that imports zod skips it.
 *
 * - Portuguese messages: the schemas give their own; the locale covers
 *   whatever they leave out (an unexpected type, a missing field).
 * - `jitless`: zod would otherwise probe `new Function("")` when the first
 *   object schema is built, to compile faster parsers. The page's CSP forbids
 *   eval (`server/security-headers.ts`), so in the browser the probe is a CSP
 *   violation on every page load. Parsing without it is plenty fast here.
 */
z.config({ ...pt(), jitless: true });
