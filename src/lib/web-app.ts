/*
 * The installed app (PWA) on the browser side: the service worker's
 * registration and the invitation to install. The worker itself is
 * `service-worker.js`; what it may cache is written there.
 */

/** What the screen offers to install the app on this device. */
export type InstallOffer =
	/** Chromium (Android, desktop) handed over its install prompt: a button opens it. */
	| "prompt"
	/** iPhone or iPad: no prompt exists, only the steps in Safari's share menu. */
	| "ios-steps"
	/** Already running installed, or a browser with no way to install. */
	| "none";

/** What decides the offer, read from the browser (`readInstallSituation`). */
export interface InstallSituation {
	/** Running as the installed app (its own window, no browser bar). */
	standalone: boolean;
	/** A `beforeinstallprompt` was kept and not used yet. */
	canPrompt: boolean;
	userAgent: string;
	/** `navigator.platform`; iPadOS presents itself as a Mac with touch. */
	platform: string;
	maxTouchPoints: number;
}

function isAppleMobile(situation: InstallSituation): boolean {
	if (/iPhone|iPad|iPod/.test(situation.userAgent)) return true;
	return situation.platform === "MacIntel" && situation.maxTouchPoints > 1;
}

/** Which invitation to show, if any. */
export function installOfferFor(situation: InstallSituation): InstallOffer {
	if (situation.standalone) return "none";
	if (situation.canPrompt) return "prompt";
	if (isAppleMobile(situation)) return "ios-steps";
	return "none";
}

/** The event Chromium fires when the app can be installed (not in the DOM types). */
interface BeforeInstallPromptEvent extends Event {
	prompt(): Promise<void>;
	readonly userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/** Where the inline script of the page head leaves an offer made before the app started. */
const EARLY_PROMPT_KEY = "__gcopInstallPrompt";

/**
 * Inline in the page head (`routes/__root.tsx`), so it runs before the app:
 * Chromium may fire `beforeinstallprompt` before React starts, and an event
 * nobody listened to is lost. Keeps it (and stops the browser's own banner)
 * for `keepInstallPrompt` to pick up. The router gives it the page's CSP nonce.
 */
export const EARLY_INSTALL_PROMPT_SCRIPT = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.${EARLY_PROMPT_KEY}=e})`;

type EarlyPromptWindow = Window & { [EARLY_PROMPT_KEY]?: BeforeInstallPromptEvent };

let keptPrompt: BeforeInstallPromptEvent | null = null;
let started = false;
const listeners = new Set<() => void>();

function changed(): void {
	for (const listener of listeners) listener();
}

function isStandalone(): boolean {
	const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone;
	return (
		window.matchMedia("(display-mode: standalone)").matches || iosStandalone === true
	);
}

function readInstallSituation(): InstallSituation {
	return {
		standalone: isStandalone(),
		canPrompt: keptPrompt !== null,
		userAgent: navigator.userAgent,
		platform: navigator.platform,
		maxTouchPoints: navigator.maxTouchPoints,
	};
}

/** The current offer; "none" on the server, where nothing is known yet. */
export function currentInstallOffer(): InstallOffer {
	if (typeof window === "undefined") return "none";
	return installOfferFor(readInstallSituation());
}

/** Calls `listener` whenever the offer may have changed; answers the unsubscribe. */
export function watchInstallOffer(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

/**
 * Opens the browser's install prompt kept earlier. It can be used only once:
 * whatever the answer, the button goes away until the browser offers it again.
 */
export async function openInstallPrompt(): Promise<void> {
	const prompt = keptPrompt;
	if (!prompt) return;
	keptPrompt = null;
	delete (window as EarlyPromptWindow)[EARLY_PROMPT_KEY];
	changed();
	try {
		await prompt.prompt();
		await prompt.userChoice;
	} catch {
		// The browser refused to show it (already used, or not allowed now):
		// nothing to tell the user, the app works the same.
	}
}

function keepInstallPrompt(): void {
	keptPrompt = (window as EarlyPromptWindow)[EARLY_PROMPT_KEY] ?? null;
	if (keptPrompt) changed();
	window.addEventListener("beforeinstallprompt", (event) => {
		// Keeps the browser from showing its own banner: the app offers it in its menus.
		event.preventDefault();
		keptPrompt = event as BeforeInstallPromptEvent;
		changed();
	});
	window.addEventListener("appinstalled", () => {
		keptPrompt = null;
		changed();
	});
}

/**
 * Registers `/sw.js`, only in a production build (development has no worker)
 * and in a secure context (HTTPS, or localhost). A failure only means the app
 * works without it, as before.
 */
function registerServiceWorker(): void {
	if (!import.meta.env.PROD) return;
	if (!window.isSecureContext || !("serviceWorker" in navigator)) return;
	const register = () => {
		navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
	};
	if (document.readyState === "complete") register();
	else window.addEventListener("load", register, { once: true });
}

/**
 * A page shown again from the back/forward cache is reloaded: after "Sair",
 * "back" must not show a clinic's screen from memory. Pages go with
 * `no-store`, which already keeps them out of that cache in Chromium; this
 * covers the browsers that keep them anyway.
 */
function reloadFromBackForwardCache(): void {
	window.addEventListener("pageshow", (event) => {
		if (event.persisted) window.location.reload();
	});
}

/** Called once when the app starts in the browser (root of the routes). */
export function startWebApp(): void {
	if (started) return;
	started = true;
	keepInstallPrompt();
	reloadFromBackForwardCache();
	registerServiceWorker();
}
