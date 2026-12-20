import { createFileRoute } from "@tanstack/react-router";
import { clinicLogoResponse } from "../../../../server/clinic-logo-response.ts";
import { currentUser, repositories } from "../../../../server/session.ts";

/**
 * The clinic's logo image, for `<img>` (see `components/clinic-logo.tsx`).
 * Members of the clinic only; everything else is a 404.
 */
export const Route = createFileRoute("/api/clinics/$clinic/logo")({
	server: {
		handlers: {
			GET: async ({ request, params }) => {
				const user = await currentUser();
				return clinicLogoResponse(repositories(), {
					userId: user?.id ?? null,
					clinicSlug: params.clinic,
					version: new URL(request.url).searchParams.get("v"),
				});
			},
		},
	},
});
