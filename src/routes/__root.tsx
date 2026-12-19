import {
	createRootRoute,
	type ErrorComponentProps,
	HeadContent,
	Scripts,
	useRouter,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import appCss from "../styles.css?url";

export const Route = createRootRoute({
	head: () => ({
		meta: [
			{ charSet: "utf-8" },
			{ name: "viewport", content: "width=device-width, initial-scale=1" },
			{ name: "robots", content: "noindex, nofollow" },
			{ title: "GCOP" },
		],
		links: [{ rel: "stylesheet", href: appCss }],
	}),
	shellComponent: RootDocument,
	errorComponent: RootError,
	notFoundComponent: () => (
		<main className="mx-auto max-w-md p-6">
			<h1 className="text-xl font-semibold">Página não encontrada</h1>
			<a className="mt-4 inline-block underline" href="/">
				Voltar ao início
			</a>
		</main>
	),
});

/**
 * Any failure a screen did not handle itself. The error is not shown: it may
 * carry details that mean nothing to the user. "Tentar de novo" reloads the
 * data of the current screen.
 */
function RootError({ reset }: ErrorComponentProps) {
	const router = useRouter();

	async function retry() {
		await router.invalidate();
		reset();
	}

	return (
		<main className="mx-auto max-w-md p-6">
			<h1 className="text-xl font-semibold">Algo deu errado</h1>
			<p className="mt-2 text-muted-foreground">
				Não foi possível carregar esta página. Seus dados não foram alterados.
			</p>
			<div className="mt-4 flex gap-4">
				<button type="button" className="underline" onClick={retry}>
					Tentar de novo
				</button>
				<a className="underline" href="/">
					Voltar ao início
				</a>
			</div>
		</main>
	);
}

function RootDocument({ children }: { children: ReactNode }) {
	return (
		<html lang="pt-BR">
			<head>
				<HeadContent />
			</head>
			<body>
				{children}
				<Scripts />
			</body>
		</html>
	);
}
