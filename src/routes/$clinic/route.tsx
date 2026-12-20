import {
	createFileRoute,
	isNotFound,
	notFound,
	Outlet,
	rootRouteId,
} from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import { useEffect, useState } from "react";
import { ClinicLogo } from "../../components/clinic-logo.tsx";
import { ClinicBottomNav, ClinicTopNav } from "../../components/clinic-nav.tsx";
import { ClinicNotFound } from "../../components/clinic-not-found.tsx";
import { ConfirmDialog } from "../../components/confirm-dialog.tsx";
import { Button } from "../../components/ui/button.tsx";
import { Toaster } from "../../components/ui/sonner.tsx";
import { authClient } from "../../lib/auth-client.ts";
import { keepForOffline, keptWhileOffline } from "../../lib/offline.ts";
import { clinicHead } from "../../lib/page-title.ts";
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
			// Without connection, the last shell of this page keeps the header and
			// menu; the screen itself then says "Sem conexão" (lib/offline.ts).
			const shell = await keptWhileOffline(`shell:${params.clinic}`, () =>
				getClinicShell({ data: { clinicSlug: params.clinic } }),
			);
			return { shell };
		} catch (error) {
			// Unknown clinic (or no access): there is no layout to keep, so the
			// plain root page answers instead of this route's own "not found".
			if (isNotFound(error)) throw notFound({ routeId: rootRouteId });
			throw error;
		}
	},
	// Partners, procedures, payers and payment methods, for every screen below
	// (`useClinicOptions`), instead of one read per list change.
	loader: ({ params }) =>
		keptWhileOffline(`options:${params.clinic}`, () =>
			getClinicOptions({ data: { clinicSlug: params.clinic } }),
		),
	staleTime: OPTIONS_STALE_MS,
	// The clinic's name until a screen names itself; "not found" for an
	// address under the clinic that matches no screen.
	head: ({ match }) => clinicHead("", match),
	component: ClinicLayout,
	// An address under the clinic that matches no screen. (A record that does
	// not exist is answered by the screen's own `notFoundComponent`, and a
	// clinic the user cannot open by the root one.)
	notFoundComponent: ClinicNotFound,
});

/** The destinations are listed in `components/clinic-nav.tsx`. */
function ClinicLayout() {
	const { shell } = Route.useRouteContext();
	const options = Route.useLoaderData();
	const params = Route.useParams();
	const [askingSignOut, setAskingSignOut] = useState(false);

	// The first screen came as HTML: its shell and options were loaded on the
	// server, so they are kept here for moving between screens offline.
	useEffect(() => {
		keepForOffline(`shell:${params.clinic}`, shell);
		keepForOffline(`options:${params.clinic}`, options);
	}, [params.clinic, shell, options]);

	/**
	 * A full page load, not a move inside the app: nothing this page held in
	 * memory (screens, kept answers) survives, and "back" asks the server again,
	 * which answers the login (pages go with `no-store`, server/privacy-headers.ts).
	 */
	async function signOut(): Promise<"stay"> {
		await authClient.signOut();
		window.location.assign("/login");
		// The dialog stays (on "Saindo…") until the login page replaces this one.
		return "stay";
	}

	return (
		<div className="flex min-h-dvh flex-col">
			{/* Header and navigation never go to paper (the partner report prints). */}
			{/* Safe areas: under the notch and beside it in landscape (viewport-fit=cover). */}
			<header className="flex items-center justify-between gap-3 border-b pt-[calc(0.75rem+env(safe-area-inset-top))] pr-[calc(1rem+env(safe-area-inset-right))] pb-3 pl-[calc(1rem+env(safe-area-inset-left))] print:hidden">
				<ClinicBrand clinic={shell.clinic} />
				{/* The only "Sair" of every layout; it asks first (a slip of the thumb). */}
				<Button
					variant="ghost"
					size="sm"
					className="shrink-0"
					onClick={() => setAskingSignOut(true)}
				>
					<LogOut aria-hidden="true" />
					Sair
				</Button>
			</header>
			<ClinicTopNav clinic={params.clinic} overdueFollowUps={shell.overdueFollowUps} />
			<main className="mx-auto w-full max-w-5xl flex-1 pt-4 pr-[calc(1rem+env(safe-area-inset-right))] pb-[calc(6rem+env(safe-area-inset-bottom))] pl-[calc(1rem+env(safe-area-inset-left))] lg:pb-8">
				<Outlet />
			</main>
			<ClinicBottomNav
				clinic={params.clinic}
				overdueFollowUps={shell.overdueFollowUps}
			/>
			<ConfirmDialog
				open={askingSignOut}
				onOpenChange={setAskingSignOut}
				title="Sair da conta?"
				description="Para voltar, entre de novo com o seu e-mail e a sua senha."
				confirmLabel="Sair"
				pendingLabel="Saindo…"
				onConfirm={signOut}
			/>
			{/* Phones: at the bottom, above the menu bar; wide screens: bottom right
			    (the offset lives in styles.css, "--toast-bottom"). */}
			<Toaster
				position="bottom-right"
				containerAriaLabel="Avisos"
				offset={{ bottom: "var(--toast-bottom)", right: "1.5rem" }}
				mobileOffset={{
					bottom: "var(--toast-bottom)",
					left: "calc(1rem + env(safe-area-inset-left))",
					right: "calc(1rem + env(safe-area-inset-right))",
				}}
			/>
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
