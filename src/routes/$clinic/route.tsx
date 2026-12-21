import {
	createFileRoute,
	isNotFound,
	isRedirect,
	notFound,
	Outlet,
	redirect,
	rootRouteId,
	useMatches,
} from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import { useEffect, useState } from "react";
import { ClinicLogo } from "../../components/clinic-logo.tsx";
import { ClinicBottomNav, ClinicTopNav } from "../../components/clinic-nav.tsx";
import { ClinicNotFound } from "../../components/clinic-not-found.tsx";
import { ConfirmDialog } from "../../components/confirm-dialog.tsx";
import { Button } from "../../components/ui/button.tsx";
import { Toaster } from "../../components/ui/sonner.tsx";
import { useScreenFocus } from "../../components/use-screen-focus.ts";
import { loginPath } from "../../core/domain/return-path.ts";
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
	beforeLoad: async ({ params, location }) => {
		try {
			// Without connection, the last shell of this page keeps the header and
			// menu; the screen itself then says "Sem conexão" (lib/offline.ts).
			const shell = await keptWhileOffline(`shell:${params.clinic}`, () =>
				getClinicShell({ data: { clinicSlug: params.clinic } }),
			);
			// The root sets it on <html> (lib/clinic-theme.ts).
			return { shell, clinicTheme: shell.clinic.theme };
		} catch (error) {
			// Unknown clinic (or no access): there is no layout to keep, so the
			// plain root page answers instead of this route's own "not found".
			if (isNotFound(error)) throw notFound({ routeId: rootRouteId });
			// No session (a page opened from a link or a bookmark): the login page,
			// which comes back here afterwards. In the browser the middleware
			// already did the same (`withClinic`).
			if (isRedirect(error)) throw redirect({ href: loginPath(location.href) });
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
	// A twelve-month grid asks for a wider panel (`staticData.widePanel`).
	const widePanel = useMatches({
		select: (matches) => matches.some((match) => match.staticData.widePanel === true),
	});
	useScreenFocus();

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
		<div className="app-backdrop flex min-h-dvh flex-col">
			<SkipToContent />
			{/* Header and navigation never go to paper (the partner report prints). */}
			{/* Safe areas: under the notch and beside it in landscape (viewport-fit=cover). */}
			{/* The theme's band: its tint over the flowers (styles.css, `.app-band`). */}
			<header className="app-band flex items-center justify-between gap-3 border-b pt-[calc(0.75rem+env(safe-area-inset-top))] pr-[calc(1rem+env(safe-area-inset-right))] pb-3 pl-[calc(1rem+env(safe-area-inset-left))] print:hidden">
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
			{/* Focusable by script only: the skip link and a dialog whose opener is gone. */}
			<main
				id={MAIN_ID}
				tabIndex={-1}
				className={`app-panel mx-auto outline-none w-full max-w-5xl ${widePanel ? "xl:max-w-7xl" : ""} flex-1 pt-4 pr-[calc(1rem+env(safe-area-inset-right))] pb-[calc(6rem+env(safe-area-inset-bottom))] pl-[calc(1rem+env(safe-area-inset-left))] lg:my-6 lg:px-8 lg:pt-6 lg:pb-8`}
			>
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

/** The `id` of the clinic layout's `<main>`, target of "Pular para o conteúdo". */
const MAIN_ID = "conteudo";

/**
 * "Pular para o conteúdo": the first thing Tab reaches, shown only while it
 * has focus, so a keyboard or screen reader user skips the header and the
 * menu. It moves focus by script: following `#conteudo` would put the hash in
 * the address, which the router takes for a navigation.
 */
function SkipToContent() {
	return (
		<a
			href={`#${MAIN_ID}`}
			onClick={(event) => {
				event.preventDefault();
				const main = document.getElementById(MAIN_ID);
				main?.focus();
				main?.scrollIntoView({ block: "start" });
			}}
			className="sr-only z-50 rounded-md bg-background font-medium shadow-md focus:not-sr-only focus:px-4 focus:py-3 focus:fixed focus:top-[calc(0.5rem+env(safe-area-inset-top))] focus:left-[calc(0.5rem+env(safe-area-inset-left))] print:hidden"
		>
			Pular para o conteúdo
		</a>
	);
}

/**
 * The clinic in the header: its logo with the name beside it, or just the
 * name when there is no logo. With a logo the name is decoration for who
 * sees it (the image already says it to a screen reader). On a phone the
 * logo takes at most 40% of the row and the name wraps to two lines.
 */
function ClinicBrand({ clinic }: { clinic: { name: string; logoUrl: string | null } }) {
	const nameClass =
		"min-w-0 line-clamp-2 font-heading text-base leading-tight font-semibold wrap-anywhere sm:text-lg";
	const name = <span className={nameClass}>{clinic.name}</span>;
	if (clinic.logoUrl === null) return name;
	return (
		<span className="flex min-w-0 items-center gap-3">
			{/* A light plate behind it: a logo drawn in a dark line stays visible on the tint. */}
			<span className="flex max-w-[40%] shrink-0 items-center rounded-md bg-card/80 p-1 sm:max-w-none">
				<ClinicLogo
					src={clinic.logoUrl}
					name={clinic.name}
					className="h-auto max-h-8 max-w-full sm:h-8 sm:max-w-48"
					fallback={<span className="sr-only">{clinic.name}</span>}
				/>
			</span>
			<span aria-hidden="true" className={nameClass}>
				{clinic.name}
			</span>
		</span>
	);
}
