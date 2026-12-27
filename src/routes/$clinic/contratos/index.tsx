import { createFileRoute, redirect } from "@tanstack/react-router";

/*
 * The old "Contratos" screen (until phase 13): its payers are now a list in the
 * settings, and what they pay is registered in "Recebimentos".
 */
export const Route = createFileRoute("/$clinic/contratos/")({
	beforeLoad: ({ params }) => {
		throw redirect({
			to: "/$clinic/configuracoes",
			params: { clinic: params.clinic },
			search: { tab: "payers" },
			replace: true,
		});
	},
});
