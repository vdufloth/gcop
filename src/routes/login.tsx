import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { Button } from "../components/ui/button.tsx";
import { Input } from "../components/ui/input.tsx";
import { Label } from "../components/ui/label.tsx";
import { authClient } from "../lib/auth-client.ts";
import { pageTitle } from "../lib/page-title.ts";
import { loginLanding } from "../server/clinic.functions.ts";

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
	beforeLoad: async ({ search }) => {
		const { landing } = await loginLanding({ data: { redirect: search.redirect } });
		if (landing !== null) throw redirect({ href: landing });
	},
	head: () => ({ meta: [{ title: pageTitle("Entrar") }] }),
	component: Login,
});

function Login() {
	const navigate = useNavigate();
	const search = Route.useSearch();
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
		<main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center py-6 pr-[calc(1.5rem+env(safe-area-inset-right))] pl-[calc(1.5rem+env(safe-area-inset-left))]">
			<h1 className="text-2xl font-semibold">GCOP</h1>
			<p className="mt-1 text-sm text-muted-foreground">
				Gestão de Clínica Odontopediátrica
			</p>
			<form method="post" className="mt-8 flex flex-col gap-4" onSubmit={onSubmit}>
				<div className="flex flex-col gap-2">
					<Label htmlFor="email">E-mail</Label>
					<Input
						id="email"
						name="email"
						type="email"
						autoComplete="username"
						required
					/>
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
		</main>
	);
}
