import { createFileRoute } from "@tanstack/react-router";
import { sql } from "drizzle-orm";
import { getDb } from "../../infra/db/client.ts";

export const Route = createFileRoute("/api/health")({
	server: {
		handlers: {
			GET: () => {
				try {
					getDb().run(sql`select 1`);
					return Response.json({ status: "ok" });
				} catch {
					return Response.json({ status: "error" }, { status: 503 });
				}
			},
		},
	},
});
