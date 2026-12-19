import { createFileRoute } from "@tanstack/react-router";
import { pingDb } from "../../infra/db/client.ts";

export const Route = createFileRoute("/api/health")({
	server: {
		handlers: {
			GET: async () =>
				(await pingDb())
					? Response.json({ status: "ok" })
					: Response.json({ status: "error" }, { status: 503 }),
		},
	},
});
