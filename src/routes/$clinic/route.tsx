import {
	createFileRoute,
	isNotFound,
	notFound,
	Outlet,
	rootRouteId,
	useNavigate,
} from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import { ClinicBottomNav, ClinicTopNav } from "../../components/clinic-nav.tsx";
import { ClinicNotFound } from "../../components/clinic-not-found.tsx";
import { Button } from "../../components/ui/button.tsx";
import { Toaster } from "../../components/ui/sonner.tsx";
import { authClient } from "../../lib/auth-client.ts";
import { getClinicShell } from "../../server/clinic.functions.ts";

export const Route = createFileRoute("/$clinic")({
	beforeLoad: async ({ params }) => {
		try {
			return { shell: await getClinicShell({ data: { clinicSlug: params.clinic } }) };
		} catch (error) {
			// Unknown clinic (or no access): there is no layout to keep, so the
			// plain root page answers instead of this route's own "not found".
			if (isNotFound(error)) throw notFound({ routeId: rootRouteId });
			throw error;
		}
	},
	component: ClinicLayout,
	notFoundComponent: NotFoundInClinic,
});

/**
 * An address under the clinic that matches no screen. (A record that does not
 * exist is answered by the screen's own `notFoundComponent`, and a clinic the
 * user cannot open by the root one.)
 */
function NotFoundInClinic() {
	const { clinic } = Route.useParams();
	return <ClinicNotFound clinic={clinic} />;
}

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
