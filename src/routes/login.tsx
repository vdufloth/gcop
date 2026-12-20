import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { ClinicLogo } from "../components/clinic-logo.tsx";
import { ToothMark } from "../components/tooth-mark.tsx";
import { Button } from "../components/ui/button.tsx";
import { Input } from "../components/ui/input.tsx";
import { Label } from "../components/ui/label.tsx";
import { authClient } from "../lib/auth-client.ts";
import { pageTitle } from "../lib/page-title.ts";
import { getLoginBranding, loginLanding } from "../server/clinic.functions.ts";

/**
 * `redirect`: the page asked for before the session was asked for. Kept as
 * text here; only the server decides whether it is followed (see
 * `core/domain/return-path.ts`).
 */
interface LoginSearch {
	redirect?: string;
}

export const Route = createFileRoute("/login")({
	validateSearch: (search: Record<string, unknown>): LoginSearch =>
		typeof search.redirect === "string" ? { redirect: search.redirect } : {},
	// Already signed in (a bookmark, "back" after entering): on to the page
	// asked for, or to the clinic, which `/` picks (or says that the user has none).
	// Otherwise the form, with the clinic's name, logo and theme when the page
	// asked for or the last sign-in on this browser names one.
	beforeLoad: async ({ search }) => {
		const data = { redirect: search.redirect };
		const [{ landing }, branding] = await Promise.all([
			loginLanding({ data }),
			getLoginBranding({ data }),
		]);
		if (landing !== null) throw redirect({ href: landing });
		// The root sets the theme on <html> (lib/clinic-theme.ts).
		return { branding, clinicTheme: branding?.theme };
	},
	head: ({ match }) => ({
		meta: [{ title: pageTitle("Entrar", match.context.branding?.name ?? "") }],
	}),
	component: Login,
});

function Login() {
	const navigate = useNavigate();
	const search = Route.useSearch();
	const { branding } = Route.useRouteContext();
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);

	async function onSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		setPending(true);
		setError(null);
		try {
			const result = await authClient.signIn.email({
				email: String(form.get("email")),
				password: String(form.get("password")),
			});
			if (result.error) {
				setPending(false);
				setError("E-mail ou senha incorretos.");
				return;
			}
			// "Entrando…" stays until the next page shows.
			// Signed in already: if the way back cannot be checked, the clinic's home.
			const landing = await loginLanding({ data: { redirect: search.redirect } }).then(
				(answer) => answer.landing,
				() => null,
			);
			await navigate({ href: landing ?? "/" });
		} catch {
			// No connection, or the next page failed to load: the button comes back.
			setPending(false);
			setError("Não foi possível entrar agora. Tente de novo.");
		}
	}

	return (
		<div className="app-backdrop app-backdrop-quiet flex min-h-dvh flex-col">
			{/* One card: the theme's band with who the login is for, then the form.
			    Phones: the whole screen, the band on top; wide screens: a card in
			    the middle of the flowers. */}
			<main className="app-panel flex w-full flex-1 flex-col lg:mx-auto lg:my-auto lg:max-w-md lg:flex-none lg:overflow-hidden">
				<div className="app-band border-b pt-[calc(1.5rem+env(safe-area-inset-top))] pr-[calc(1.5rem+env(safe-area-inset-right))] pb-5 pl-[calc(1.5rem+env(safe-area-inset-left))] lg:px-10 lg:pt-8">
					<LoginBrand branding={branding ?? null} />
				</div>
				<div className="mx-auto w-full max-w-sm pt-6 pr-[calc(1.5rem+env(safe-area-inset-right))] pb-[calc(1.5rem+env(safe-area-inset-bottom))] pl-[calc(1.5rem+env(safe-area-inset-left))] lg:max-w-none lg:px-10 lg:pt-8 lg:pb-10">
					<LoginForm error={error} pending={pending} onSubmit={onSubmit} />
				</div>
			</main>
		</div>
	);
}

/**
 * Who the login is for: the clinic's logo (or the tooth) and its name, or,
 * with no clinic known, the app's tooth and "GCOP". The app's own name stays
 * small under a clinic's: the installed app is "GCOP" for every clinic.
 */
function LoginBrand({
	branding,
}: {
	branding: { name: string; logoUrl: string | null } | null;
}) {
	const tooth = <ToothMark className="size-14 bg-card shadow-xs" />;
	const [mark, title, subtitle] =
		branding === null
			? [tooth, "GCOP", "Gestão de Clínica Odontopediátrica"]
			: [
					<ClinicLogo
						key="logo"
						src={branding.logoUrl}
						name=""
						// A light plate, as in the header: a dark-line logo stays visible.
						className="max-h-16 max-w-48 rounded-md bg-card/80 p-1"
						fallback={tooth}
					/>,
					branding.name,
					"Entrar no GCOP",
				];
	return (
		// A wide logo goes above the name instead of squeezing it.
		<div className="flex flex-wrap items-center gap-x-4 gap-y-3">
			{mark}
			<div className="min-w-40 flex-1">
				<h1 className="text-2xl leading-tight font-semibold wrap-anywhere">{title}</h1>
				<p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
			</div>
		</div>
	);
}

function LoginForm({
	error,
	pending,
	onSubmit,
}: {
	error: string | null;
	pending: boolean;
	onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
	return (
		<form method="post" className="flex flex-col gap-4" onSubmit={onSubmit}>
			<div className="flex flex-col gap-2">
				<Label htmlFor="email">E-mail</Label>
				<Input id="email" name="email" type="email" autoComplete="username" required />
			</div>
			<div className="flex flex-col gap-2">
				<Label htmlFor="password">Senha</Label>
				<Input
					id="password"
					name="password"
					type="password"
					autoComplete="current-password"
					required
				/>
			</div>
			{error ? (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			) : null}
			<Button type="submit" disabled={pending}>
				{pending ? "Entrando…" : "Entrar"}
			</Button>
		</form>
	);
}
