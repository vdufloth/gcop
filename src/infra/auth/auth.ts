import { type BetterAuthPlugin, betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "../../core/domain/account.ts";
import type { Db } from "../db/client.ts";
import * as schema from "../db/schema.ts";
import { ipAddressOptions } from "./client-address.ts";
import { onlyServedRoutes } from "./served-routes.ts";

export const AUTH_SECRET_MIN_LENGTH = 32;

/**
 * The session-signing secret, or an error when it is missing or weak. The
 * library would otherwise fall back to a well-known default outside
 * production. The message never contains the secret, only its length.
 *
 * Example: `assertAuthSecret(process.env.BETTER_AUTH_SECRET)`.
 */
export function assertAuthSecret(secret: string | undefined): string {
	const length = secret?.length ?? 0;
	if (secret !== undefined && length >= AUTH_SECRET_MIN_LENGTH) return secret;
	throw new Error(
		`BETTER_AUTH_SECRET must have at least ${AUTH_SECRET_MIN_LENGTH} characters, got ${length}. Generate one with: openssl rand -base64 32`,
	);
}

/**
 * Password guessing: ten attempts a minute. Sign-in counts them per client IP
 * (below); a password change counts them per session, with
 * `ACCOUNT_PASSWORD_ATTEMPT_LIMIT` as the ceiling for all sessions of one
 * account (`session-account.ts`).
 */
export const PASSWORD_ATTEMPT_LIMIT = { window: 60, max: 10 } as const;
export const ACCOUNT_PASSWORD_ATTEMPT_LIMIT = { window: 60, max: 30 } as const;

/**
 * Requests per window, per client IP. Kept in memory: one process serves the
 * app. The IP comes from the header `clientIpHeader` names, or from
 * `X-Forwarded-For` without one (`client-address.ts`).
 */
const RATE_LIMIT = {
	enabled: true,
	storage: "memory",
	window: 60,
	max: 120,
	customRules: {
		"/sign-in/email": PASSWORD_ATTEMPT_LIMIT,
	},
} as const;

/**
 * Builds the auth instance. Sign-up is closed: accounts are created with
 * `mise run user:create`, which builds its own instance with `allowSignUp`.
 * A sign-up never signs the new account in. Over HTTP the instance answers
 * only the routes in `SERVED_AUTH_PATHS`; a password is changed through the
 * app's own server function (`changeOwnPassword`), never a library route.
 *
 * This module must not import the web framework, because the maintenance
 * scripts run it with plain Node in the production image.
 *
 * Example: `createAuth({ db, secret: process.env.BETTER_AUTH_SECRET })`.
 */
export function createAuth(options: {
	db: Db;
	/** Checked with `assertAuthSecret`; pass it explicitly, tests included. */
	secret: string | undefined;
	/**
	 * The only header the client's IP is read from (`GCOP_CLIENT_IP_HEADER`,
	 * already checked by `parseClientIpHeader`); absent or null: the library's
	 * default, `X-Forwarded-For`.
	 */
	clientIpHeader?: string | null;
	allowSignUp?: boolean;
	plugins?: BetterAuthPlugin[];
}) {
	return betterAuth({
		secret: assertAuthSecret(options.secret),
		database: drizzleAdapter(options.db, { provider: "sqlite", schema }),
		emailAndPassword: {
			enabled: true,
			disableSignUp: !options.allowSignUp,
			autoSignIn: false,
			minPasswordLength: PASSWORD_MIN_LENGTH,
			maxPasswordLength: PASSWORD_MAX_LENGTH,
		},
		rateLimit: RATE_LIMIT,
		advanced: { ipAddress: ipAddressOptions(options.clientIpHeader ?? null) },
		telemetry: { enabled: false },
		// The cookie plugin of the web app must stay last (the library warns).
		plugins: [onlyServedRoutes(), ...(options.plugins ?? [])],
	});
}

export type Auth = ReturnType<typeof createAuth>;
