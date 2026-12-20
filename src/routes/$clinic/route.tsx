import {
	createFileRoute,
	isNotFound,
	notFound,
	Outlet,
	rootRouteId,
	useNavigate,
} from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import { ClinicLogo } from "../../components/clinic-logo.tsx";
import { ClinicBottomNav, ClinicTopNav } from "../../components/clinic-nav.tsx";
import { ClinicNotFound } from "../../components/clinic-not-found.tsx";
import { Button } from "../../components/ui/button.tsx";
import { Toaster } from "../../components/ui/sonner.tsx";
import { authClient } from "../../lib/auth-client.ts";
import { getClinicOptions, getClinicShell } from "../../server/clinic.functions.ts";

/**
 * How long the options of forms and filters are reused while moving between
 * screens. A change saved in this browser reloads them at once
 * (`router.invalidate()`); one made elsewhere shows up after this long.
 */
const OPTIONS_STALE_MS = 5 * 60 * 1000;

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
	// Partners, procedures, payers and payment methods, for every screen below
	// (`useClinicOptions`), instead of one read per list change.
	loader: ({ params }) => getClinicOptions({ data: { clinicSlug: params.clinic } }),
	staleTime: OPTIONS_STALE_MS,
	component: ClinicLayout,
	// An address under the clinic that matches no screen. (A record that does
	// not exist is answered by the screen's own `notFoundComponent`, and a
	// clinic the user cannot open by the root one.)
	notFoundComponent: ClinicNotFound,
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
			{/* Header and navigation never go to paper (the partner report prints). */}
			<header className="flex items-center justify-between gap-3 border-b px-4 py-3 print:hidden">
				<ClinicBrand clinic={shell.clinic} />
				<Button variant="ghost" size="sm" className="shrink-0" onClick={signOut}>
					<LogOut aria-hidden="true" />
					Sair
				</Button>
			</header>
			<ClinicTopNav clinic={params.clinic} overdueFollowUps={shell.overdueFollowUps} />
			<main className="mx-auto w-full max-w-5xl flex-1 p-4 pb-24 lg:pb-8">
				<Outlet />
			</main>
			<ClinicBottomNav
				clinic={params.clinic}
				overdueFollowUps={shell.overdueFollowUps}
				onSignOut={signOut}
			/>
			<Toaster position="top-center" />
		</div>
	);
}

/**
 * The clinic in the header: its logo with the name beside it, or just the
 * name when there is no logo. With a logo the name is decoration for who
 * sees it (the image already says it to a screen reader).
 */
function ClinicBrand({
	clinic,
}: {
	clinic: { slug: string; name: string; logoVersion: string | null };
}) {
	const name = <span className="min-w-0 truncate font-semibold">{clinic.name}</span>;
	if (clinic.logoVersion === null) return name;
	return (
		<span className="flex min-w-0 items-center gap-3">
			<ClinicLogo
				clinic={clinic.slug}
				name={clinic.name}
				version={clinic.logoVersion}
				className="h-8 max-w-32 shrink-0 sm:max-w-48"
				fallback={name}
			/>
			<span
				aria-hidden="true"
				className="hidden min-w-0 truncate font-semibold sm:block"
			>
				{clinic.name}
			</span>
		</span>
	);
}
