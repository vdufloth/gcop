import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import { ClinicBottomNav, ClinicTopNav } from "../../components/clinic-nav.tsx";
import { Button } from "../../components/ui/button.tsx";
import { Toaster } from "../../components/ui/sonner.tsx";
import { authClient } from "../../lib/auth-client.ts";
import { getClinicShell } from "../../server/clinic.functions.ts";

export const Route = createFileRoute("/$clinic")({
	beforeLoad: async ({ params }) => ({
		shell: await getClinicShell({ data: { clinicSlug: params.clinic } }),
	}),
	component: ClinicLayout,
});

/** The destinations are listed in `components/clinic-nav.tsx`. */
function ClinicLayout() {
	const { shell } = Route.useRouteContext();
	const params = Route.useParams();
	const navigate = useNavigate();

	async function signOut() {
		await authClient.signOut();
		await navigate({ to: "/login" });
	}

	return (
		<div className="flex min-h-dvh flex-col">
			<header className="flex items-center justify-between border-b px-4 py-3">
				<span className="font-semibold">{shell.clinic.name}</span>
				<Button variant="ghost" size="sm" onClick={signOut}>
					<LogOut aria-hidden="true" />
					Sair
				</Button>
			</header>
			<ClinicTopNav clinic={params.clinic} />
			<main className="mx-auto w-full max-w-5xl flex-1 p-4 pb-24 md:pb-8">
				<Outlet />
			</main>
			<ClinicBottomNav clinic={params.clinic} onSignOut={signOut} />
			<Toaster position="top-center" />
		</div>
	);
}
