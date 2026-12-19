import { createFileRoute, redirect } from "@tanstack/react-router";
import { resolveHome } from "../server/clinic.functions.ts";

export const Route = createFileRoute("/")({
	beforeLoad: async () => {
		const { clinicSlug } = await resolveHome();
		if (clinicSlug) {
			throw redirect({ to: "/$clinic", params: { clinic: clinicSlug } });
		}
	},
	component: NoClinic,
});

function NoClinic() {
	return (
		<main className="mx-auto max-w-md p-6">
			<h1 className="text-xl font-semibold">Nenhuma clínica vinculada</h1>
			<p className="mt-2 text-muted-foreground">
				Seu usuário ainda não tem acesso a uma clínica. Peça a quem administra o sistema
				para vincular você.
			</p>
		</main>
	);
}
