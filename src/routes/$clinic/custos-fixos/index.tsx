import { createFileRoute, redirect } from "@tanstack/react-router";
import { cashFlowSearch } from "../fluxo-de-caixa/-cash-flow-search.ts";

/*
 * The old "Custos fixos" screen (until phase 11): its grid of items by month
 * became the cash flow. Links and bookmarks open it on the same year or month.
 */
export const Route = createFileRoute("/$clinic/custos-fixos/")({
	validateSearch: cashFlowSearch,
	beforeLoad: ({ params, search }) => {
		throw redirect({
			to: "/$clinic/fluxo-de-caixa",
			params: { clinic: params.clinic },
			search: { year: search.year, month: search.month },
			replace: true,
		});
	},
});
