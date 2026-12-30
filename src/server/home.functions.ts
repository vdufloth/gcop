import { createServerFn } from "@tanstack/react-start";
import {
	getHomeMonth,
	getHomeOverview,
	listUpcomingVisits,
} from "../core/use-cases/home.ts";
import type { GetMonthlySummaryInput } from "../core/use-cases/summaries.ts";
import { clinicOnly, clinicRequest } from "./action.ts";
import { withClinic } from "./clinic-middleware.ts";
import { repositories } from "./session.ts";

/** Everything the home screen shows. */
export const getHome = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicOnly)
	.handler(async ({ context: { clinicContext: context } }) => {
		return getHomeOverview(repositories(), context);
	});

/** The month's two figures of the home, for a month other than the current one. */
export const getHomeMonthFigures = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<GetMonthlySummaryInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return getHomeMonth(repositories(), context, data.input);
	});

/** Every visit of the next days, for "Próximos atendimentos". */
export const getUpcomingVisits = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicOnly)
	.handler(async ({ context: { clinicContext: context } }) => {
		return listUpcomingVisits(repositories(), context);
	});
