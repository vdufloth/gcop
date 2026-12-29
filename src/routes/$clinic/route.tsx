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
import { type CSSProperties, useEffect, useLayoutEffect, useState } from "react";
import {
	AccountMenu,
	AccountMenuText,
	UserAvatar,
} from "../../components/account-menu.tsx";
import { ClinicBottomNav } from "../../components/clinic-bottom-nav.tsx";
import { ClinicBrand } from "../../components/clinic-brand.tsx";
import { ClinicMain } from "../../components/clinic-main.tsx";
import { ClinicNotFound } from "../../components/clinic-not-found.tsx";
import { ClinicSidebar } from "../../components/clinic-sidebar.tsx";
import { ConfirmDialog } from "../../components/confirm-dialog.tsx";
import { SignInAgain } from "../../components/sign-in-again.tsx";
import { Button } from "../../components/ui/button.tsx";
import { SidebarProvider } from "../../components/ui/sidebar.tsx";
import { Toaster } from "../../components/ui/sonner.tsx";
import { useScreenFocus } from "../../components/use-screen-focus.ts";
import { useSidebarOpen } from "../../components/use-sidebar-open.ts";
import { loginPath } from "../../core/domain/return-path.ts";
import { authClient } from "../../lib/auth-client.ts";
import { leavePage } from "../../lib/back-entry.ts";
import { forgetEntries } from "../../lib/entry-memory.ts";
import { isOutdated, keepForLater, keptWhileUnreachable } from "../../lib/offline.ts";
import { setPageAccount } from "../../lib/page-account.ts";
import { clinicHead } from "../../lib/page-title.ts";
import { getClinicOptions, getClinicShell } from "../../server/clinic.functions.ts";

/**
 * How long the options of forms and filters are reused while moving between
 * screens. A change saved in this browser reloads them at once
 * (`router.invalidate()`); one made on another device shows up on the first
 * move after this long. Nothing is read when the tab comes back to the front:
 * that would reload the screen below too, under a form being filled.
 */
const OPTIONS_STALE_MS = 60 * 1000;

export const Route = createFileRoute("/$clinic")({
	beforeLoad: async ({ params, location }) => {
		try {
			// Without connection, or with the server failing, the last shell of this
			// page keeps the header and menu; the screen itself then says what went
			// wrong, if it fails too (lib/offline.ts).
			const shell = await keptWhileUnreachable(`shell:${params.clinic}`, () =>
				getClinicShell({ data: { clinicSlug: params.clinic } }),
			);
			// The root sets it on <html> (lib/clinic-theme.ts).
			return { shell, clinicTheme: shell.clinic.theme };
		} catch (error) {
			// Unknown clinic (or no access): there is no layout to keep, so the
			// plain root page answers instead of this route's own "not found".
			if (isNotFound(error)) throw notFound({ routeId: rootRouteId });
			// No session: the login page, which comes back here afterwards. A whole
			// page load, so nothing of this one is left in memory. Found out in the
			// browser, the session ended with the app in use, and the login says so.
			if (isRedirect(error)) {
				const ended = typeof window !== "undefined";
				const href = loginPath(location.href, { ended });
				throw redirect({ href, reloadDocument: true });
			}
			throw error;
		}
	},
	// Partners, procedures, payers and payment methods, for every screen below
	// (`useClinicOptions`), instead of one read per list change.
	loader: ({ params }) =>
		keptWhileUnreachable(`options:${params.clinic}`, () =>
			getClinicOptions({ data: { clinicSlug: params.clinic } }),
		),
	staleTime: OPTIONS_STALE_MS,
	// Kept from before because the server failed: the next move asks again.
	shouldReload: ({ params }) => isOutdated(`options:${params.clinic}`) || undefined,
	// The clinic's name until a screen names itself; "not found" for an
	// address under the clinic that matches no screen.
	head: ({ match }) => clinicHead("", match),
	component: ClinicLayout,
	// An address under the clinic that matches no screen. (A record that does
	// not exist is answered by the screen's own `notFoundComponent`, and a
	// clinic the user cannot open by the root one.)
	notFoundComponent: ClinicNotFound,
});

/**
 * The app's frame: from `xl` (1280 px) a sidebar; below it, a header with the
 * account menu and a bottom bar. The destinations are listed in
 * `components/clinic-nav.tsx`.
 */
function ClinicLayout() {
	const { shell } = Route.useRouteContext();
	const options = Route.useLoaderData();
	const params = Route.useParams();
	const [askingSignOut, setAskingSignOut] = useState(false);
	// A twelve-month grid asks for a wider panel (`staticData.widePanel`) and
	// gets the sidebar as icons: at 1280 px it needs the width of both.
	const grid = useMatches({
		select: (matches) =>
			matches.find((match) => match.staticData.widePanel === true)?.routeId ?? null,
	});
	// Screens made of white cards (the home) sit on the page, without the panel.
	const cards = useMatches({
		select: (matches) => matches.some((match) => match.staticData.cardsPage === true),
	});
	const sidebar = useSidebarOpen(shell.sidebarOpen, grid);
	useScreenFocus();

	// Before any effect of the screens below, which may send something.
	useLayoutEffect(() => setPageAccount(shell.userId), [shell.userId]);

	// The first screen came as HTML: its shell and options were loaded on the
	// server, so they are kept here for when the server cannot be reached.
	useEffect(() => {
		keepForLater(`shell:${params.clinic}`, shell);
		keepForLater(`options:${params.clinic}`, options);
	}, [params.clinic, shell, options]);

	/**
	 * A full page load, not a move inside the app: nothing this page held in
	 * memory (screens, kept answers) survives, and "back" asks the server again,
	 * which answers the login (pages go with `no-store`, server/privacy-headers.ts).
	 */
	async function signOut(): Promise<"stay"> {
		await authClient.signOut();
		forgetEntries();
		// Over the page's own entry: the question leaves no step of its own behind.
		leavePage(() => window.location.assign("/login"));
		// The dialog stays (on "Saindo…") until the login page replaces this one.
		return "stay";
	}

	const askSignOut = () => setAskingSignOut(true);
	return (
		<SidebarProvider
			{...sidebar}
			className={`${cards ? "app-backdrop-cards" : "app-backdrop"} print:block`}
			style={SIDEBAR_WIDTH}
		>
			<SkipToContent />
			{/* Header and navigation never go to paper (the partner report prints). */}
			<ClinicSidebar
				clinic={params.clinic}
				overdueFollowUps={shell.overdueFollowUps}
				pendingInvoices={shell.pendingInvoices}
				brand={shell.clinic}
				userName={shell.userName}
				onSignOut={askSignOut}
			/>
			<div className="flex min-w-0 flex-1 flex-col print:block">
				{/* Safe areas: under the notch and beside it in landscape (viewport-fit=cover). */}
				{/* The theme's band: its tint over the flowers (styles.css, `.app-band`). */}
				<header className="app-band flex items-center justify-between gap-3 border-b pt-[calc(0.5rem+env(safe-area-inset-top))] pr-[calc(0.75rem+env(safe-area-inset-right))] pb-2 pl-[calc(1rem+env(safe-area-inset-left))] xl:hidden print:hidden">
					<ClinicBrand clinic={shell.clinic} />
					<AccountMenu
						clinic={params.clinic}
						userName={shell.userName}
						onSignOut={askSignOut}
						side="bottom"
					>
						<Button
							variant="ghost"
							size="icon"
							className="size-11 shrink-0 rounded-full"
						>
							<UserAvatar name={shell.userName} className="size-9" />
							<AccountMenuText name={shell.userName} hidden />
						</Button>
					</AccountMenu>
				</header>
				<ClinicMain
					id={MAIN_ID}
					className={`${cards ? "" : "app-panel"} mx-auto w-full flex-1 pt-4 pr-[calc(1rem+env(safe-area-inset-right))] pb-[calc(6rem+env(safe-area-inset-bottom))] pl-[calc(1rem+env(safe-area-inset-left))] outline-none xl:mt-[calc(1.5rem+env(safe-area-inset-top))] xl:mb-6 xl:pt-6 xl:pb-8 ${grid === null ? "max-w-5xl xl:px-8" : GRID_PANEL}`}
				>
					<Outlet />
				</ClinicMain>
			</div>
			<ClinicBottomNav
				clinic={params.clinic}
				overdueFollowUps={shell.overdueFollowUps}
				pendingInvoices={shell.pendingInvoices}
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
			<SignInAgain account={{ id: shell.userId, email: shell.userEmail }} />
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
		</SidebarProvider>
	);
}

/** Leaves the usual panel (1024 px) whole beside the sidebar at 1280 px. */
const SIDEBAR_WIDTH = { "--sidebar-width": "14.5rem" } as CSSProperties;

/**
 * The panel of a twelve-month grid: up to 1280 px wide. Beside the rail of
 * icons that much only fits from 1344 px on; until then it is the whole
 * width, with thin sides, so the table keeps its 1216 px.
 */
const GRID_PANEL =
	"max-w-5xl max-[84rem]:rounded-none xl:max-w-7xl xl:px-2 min-[84rem]:px-8";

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
