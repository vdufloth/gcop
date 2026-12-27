import { createFileRoute, redirect } from "@tanstack/react-router";

/*
 * The old addresses of the "Atendimentos" screens (until phase 13). Links and
 * bookmarks open the same screen, with the same month and filters.
 *
 * Example: `/exemplo/lancamentos/novo?patient=x` → `/exemplo/atendimentos/novo?patient=x`.
 */
export const Route = createFileRoute("/$clinic/lancamentos/$")({
	beforeLoad: ({ params, location }) => {
		const rest = params._splat ? `/${encodeURI(params._splat)}` : "";
		throw redirect({
			href: `/${params.clinic}/atendimentos${rest}${location.searchStr}`,
			replace: true,
		});
	},
});
