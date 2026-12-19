import { tanstackStartCookies } from "better-auth/tanstack-start";
import { getDb } from "../db/client.ts";
import { type Auth, createAuth } from "./auth.ts";

let instance: Auth | undefined;

/** Auth instance used by the web app (sets cookies through the framework). */
export function getAuth(): Auth {
	instance ??= createAuth({
		db: getDb(),
		secret: process.env.BETTER_AUTH_SECRET,
		plugins: [tanstackStartCookies()],
	});
	return instance;
}
