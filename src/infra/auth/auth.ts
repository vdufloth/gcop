import { type BetterAuthPlugin, betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import type { Db } from "../db/client.ts";
import * as schema from "../db/schema.ts";

/**
 * Builds the auth instance. Sign-up is closed: accounts are created with
 * `mise run user:create`, which builds its own instance with `allowSignUp`.
 *
 * This module must not import the web framework, because the maintenance
 * scripts run it with plain Node in the production image.
 */
export function createAuth(options: {
	db: Db;
	allowSignUp?: boolean;
	plugins?: BetterAuthPlugin[];
}) {
	return betterAuth({
		database: drizzleAdapter(options.db, { provider: "sqlite", schema }),
		emailAndPassword: {
			enabled: true,
			disableSignUp: !options.allowSignUp,
			minPasswordLength: 10,
		},
		telemetry: { enabled: false },
		plugins: options.plugins ?? [],
	});
}

export type Auth = ReturnType<typeof createAuth>;
