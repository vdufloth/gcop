import { type BetterAuthPlugin, betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "../../core/domain/account.ts";
import type { Db } from "../db/client.ts";
import * as schema from "../db/schema.ts";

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

/** Requests per window, per client IP. Kept in memory: one process serves the app. */
const RATE_LIMIT = {
	enabled: true,
	storage: "memory",
	window: 60,
	max: 120,
	customRules: {
		// Password guessing: ten attempts a minute.
		"/sign-in/email": { window: 60, max: 10 },
	},
} as const;

/**
 * Builds the auth instance. Sign-up is closed: accounts are created with
 * `mise run user:create`, which builds its own instance with `allowSignUp`.
 * A sign-up never signs the new account in.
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
		telemetry: { enabled: false },
		plugins: options.plugins ?? [],
	});
}

export type Auth = ReturnType<typeof createAuth>;
