import { createFileRoute } from "@tanstack/react-router";
import { getAuth } from "../../../infra/auth/auth-server.ts";
import { getDb, withConnection } from "../../../infra/db/client.ts";

/** The auth library queries the database itself, so it goes through the gate. */
const handle = (request: Request) =>
	withConnection(getDb(), () => getAuth().handler(request));

export const Route = createFileRoute("/api/auth/$")({
	server: {
		handlers: {
			GET: ({ request }) => handle(request),
			POST: ({ request }) => handle(request),
		},
	},
});
