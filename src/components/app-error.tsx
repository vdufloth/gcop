import { type ErrorComponentProps, useRouter } from "@tanstack/react-router";
import { WifiOff } from "lucide-react";
import { useEffect } from "react";
import { isOfflineError } from "../lib/offline.ts";
import { Button } from "./ui/button.tsx";

/**
 * A failure a screen did not handle itself. Without connection it says so
 * ("Sem conexão") and tries again by itself when the connection comes back;
 * any other error is not shown, as it may carry details that mean nothing to
 * the user. "Tentar de novo" reloads the data of the current screen.
 *
 * The router's default error screen (`router.tsx`), so inside a clinic it
 * renders in place of the screen and the header and menu stay; also the root's.
 */
export function AppError({ error, reset }: ErrorComponentProps) {
	const router = useRouter();
	const offline = isOfflineError(error);

	async function retry() {
		await router.invalidate();
		reset();
	}

	useEffect(() => {
		if (!offline) return;
		const retryOnline = () => void retry();
		window.addEventListener("online", retryOnline);
		return () => window.removeEventListener("online", retryOnline);
	});

	if (offline) {
		return (
			<div className="mx-auto max-w-md pt-6 text-center">
				<WifiOff aria-hidden="true" className="mx-auto size-8 text-muted-foreground" />
				<h1 className="mt-3 text-xl font-semibold">Sem conexão</h1>
				<p className="mt-2 text-muted-foreground">
					Não foi possível carregar esta tela. Confira a internet do aparelho e tente de
					novo.
				</p>
				<Button className="mt-4" onClick={retry}>
					Tentar de novo
				</Button>
			</div>
		);
	}

	return (
		<div className="mx-auto max-w-md">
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
		</div>
	);
}
