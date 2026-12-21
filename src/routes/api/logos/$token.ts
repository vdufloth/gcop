import { createFileRoute } from "@tanstack/react-router";
import { publicLogoResponse } from "../../../server/public-logo-response.ts";
import { publicRequestRefusal } from "../../../server/public-request-limit.ts";
import { repositories } from "../../../server/session.ts";

/**
 * A clinic's logo image by its public token, for `<img>` on the clinic's
 * screens and on its login (see `components/clinic-logo.tsx`). Works without
 * a session; anything but a current token is a 404. Limited per client
 * address (`server/public-request-limit.ts`), so tokens cannot be swept.
 */
export const Route = createFileRoute("/api/logos/$token")({
	server: {
		handlers: {
			GET: async ({ request, params }) =>
				publicRequestRefusal("logo", request) ??
				publicLogoResponse(repositories(), params.token),
		},
	},
});
