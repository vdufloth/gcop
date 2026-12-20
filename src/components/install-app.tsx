import { Download, Share } from "lucide-react";
import { useSyncExternalStore } from "react";
import {
	currentInstallOffer,
	type InstallOffer,
	openInstallPrompt,
	watchInstallOffer,
} from "../lib/web-app.ts";
import { Section } from "./section.tsx";
import { Button } from "./ui/button.tsx";

function useInstallOffer(): InstallOffer {
	return useSyncExternalStore(watchInstallOffer, currentInstallOffer, () => "none");
}

/** Safari, Chrome and Firefox on iOS all install from their share menu. */
const IOS_STEPS = "Toque em Compartilhar e depois em Adicionar à Tela de Início.";

/**
 * The invitation to install the app, as a line of the "Mais" sheet: a button
 * where the browser can install it (Chromium), the steps on an iPhone or iPad,
 * nothing when it already runs installed or cannot be installed. `onOpen`
 * closes the sheet as the browser's prompt opens.
 */
export function InstallAppMenuItem({ onOpen }: { onOpen: () => void }) {
	const offer = useInstallOffer();
	if (offer === "prompt") {
		return (
			<Button
				variant="ghost"
				className="min-h-12 justify-start gap-3 px-3"
				onClick={() => {
					onOpen();
					void openInstallPrompt();
				}}
			>
				<Download aria-hidden="true" className="size-5" />
				Instalar app
			</Button>
		);
	}
	if (offer === "ios-steps") {
		return (
			<p className="flex items-start gap-3 px-3 py-3 text-sm">
				<Share aria-hidden="true" className="size-5 shrink-0" />
				<span>
					<span className="font-medium">Instalar app.</span> {IOS_STEPS}
				</span>
			</p>
		);
	}
	return null;
}

/** The same invitation as a block of "Minha conta". */
export function InstallAppSection() {
	const offer = useInstallOffer();
	if (offer === "none") return null;
	return (
		<Section
			title="Instalar app"
			note="Abre o GCOP na tela inicial do aparelho, em janela própria, sem a barra do navegador."
		>
			{offer === "prompt" ? (
				<Button variant="outline" className="self-start" onClick={openInstallPrompt}>
					<Download aria-hidden="true" />
					Instalar app
				</Button>
			) : (
				<p className="flex max-w-md items-start gap-2 text-sm">
					<Share aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
					<span>{IOS_STEPS}</span>
				</p>
			)}
		</Section>
	);
}
