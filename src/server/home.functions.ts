import { createServerFn } from "@tanstack/react-start";
import { getHomeOverview, listUpcomingVisits } from "../core/use-cases/home.ts";
import { clinicOnly } from "./action.ts";
import { withClinic } from "./clinic-middleware.ts";
import { repositories } from "./session.ts";

/** Everything the home screen shows. */
export const getHome = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicOnly)
	.handler(async ({ context: { clinicContext: context } }) => {
		return getHomeOverview(repositories(), context);
	});

/** Every visit of the next days, for "Próximos atendimentos". */
export const getUpcomingVisits = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicOnly)
	.handler(async ({ context: { clinicContext: context } }) => {
		return listUpcomingVisits(repositories(), context);
	});
