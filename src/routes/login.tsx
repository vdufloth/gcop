import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { ClinicLogo } from "../components/clinic-logo.tsx";
import { CredentialFields } from "../components/credential-fields.tsx";
import { FieldErrorsProvider } from "../components/form-field.tsx";
import { FormRefusal } from "../components/form-refusal.tsx";
import { ToothMark } from "../components/tooth-mark.tsx";
import { Button } from "../components/ui/button.tsx";
import { useRefusal } from "../components/use-refusal.ts";
import { forgetEntries } from "../lib/entry-memory.ts";
import { pageTitle } from "../lib/page-title.ts";
import { signInWith } from "../lib/sign-in.ts";
import { getLoginBranding, loginLanding } from "../server/clinic.functions.ts";

/**
 * `redirect`: the page asked for before the session was asked for. Kept as
 * text here; only the server decides whether it is followed (see
 * `core/domain/return-path.ts`). `ended`: the session ended with the app in
 * use, and the page says why it is here.
 */
interface LoginSearch {
	redirect?: string;
	ended?: true;
}

export const Route = createFileRoute("/login")({
	validateSearch: (search: Record<string, unknown>): LoginSearch => ({
		...(typeof search.redirect === "string" ? { redirect: search.redirect } : {}),
		...(search.ended === true ? { ended: true } : {}),
	}),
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
	const { branding } = Route.useRouteContext();
	// The session is over: nothing it searched for stays on the page.
	useEffect(forgetEntries, []);
	return (
		<div className="app-backdrop-quiet flex min-h-dvh flex-col">
			{/* One card: the theme's band with who the login is for, then the form.
			    Phones: the whole screen, the band on top; wide screens: a card in
			    the middle of the flowers. */}
			<main className="app-card flex w-full flex-1 flex-col lg:mx-auto lg:my-auto lg:max-w-md lg:flex-none lg:overflow-hidden">
				<div className="app-band border-b pt-[calc(1.5rem+env(safe-area-inset-top))] pr-[calc(1.5rem+env(safe-area-inset-right))] pb-5 pl-[calc(1.5rem+env(safe-area-inset-left))] lg:px-10 lg:pt-8">
					<LoginBrand branding={branding ?? null} />
				</div>
				<div className="mx-auto w-full max-w-sm pt-6 pr-[calc(1.5rem+env(safe-area-inset-right))] pb-[calc(1.5rem+env(safe-area-inset-bottom))] pl-[calc(1.5rem+env(safe-area-inset-left))] lg:max-w-none lg:px-10 lg:pt-8 lg:pb-10">
					<LoginForm />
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

function LoginForm() {
	const navigate = useNavigate();
	const search = Route.useSearch();
	const formRef = useRef<HTMLFormElement>(null);
	const refusal = useRefusal(formRef);
	const [pending, setPending] = useState(false);
	/** Set synchronously: two taps in the same tick must not sign in twice. */
	const submitting = useRef(false);

	/** Answers false when the button must come back. */
	async function enter(form: FormData): Promise<boolean> {
		const answer = await signInWith(form);
		if ("refusal" in answer) {
			refusal.refuse({ error: answer.refusal });
			return false;
		}
		// Signed in already: if the way back cannot be checked, the clinic's home.
		const landing = await loginLanding({ data: { redirect: search.redirect } }).then(
			(found) => found.landing,
			() => null,
		);
		await navigate({ href: landing ?? "/" });
		return true;
	}

	async function onSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (submitting.current || refusal.refuseInvalid()) return;
		submitting.current = true;
		setPending(true);
		const entered = await enter(new FormData(event.currentTarget)).catch(() => {
			// The next page failed to load.
			refusal.refuse({ error: "Não foi possível entrar agora. Tente de novo." });
			return false;
		});
		// "Entrando…" stays until the next page shows.
		if (entered) return;
		submitting.current = false;
		setPending(false);
	}

	return (
		<form
			ref={formRef}
			method="post"
			noValidate
			className="flex flex-col gap-4"
			onSubmit={onSubmit}
			onChange={(event) => refusal.edited(event.target)}
		>
			{/* The router leaves in `search` what the address had before validating
			    (`?ended=1`): only the app's own `true` counts. */}
			{search.ended === true ? (
				<p className="rounded-md border bg-muted px-3 py-2 text-sm text-foreground">
					Sua sessão terminou. Entre de novo para continuar.
				</p>
			) : null}
			<FieldErrorsProvider value={refusal.fieldErrors}>
				<CredentialFields />
			</FieldErrorsProvider>
			<FormRefusal refusal={refusal} pending={pending} />
			<Button
				type="submit"
				aria-disabled={pending}
				className="aria-disabled:opacity-50"
			>
				{pending ? "Entrando…" : "Entrar"}
			</Button>
		</form>
	);
}
