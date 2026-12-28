import { useRouterState } from "@tanstack/react-router";
import { type ReactNode, useSyncExternalStore } from "react";
import { useAppStarted } from "../lib/app-ready.ts";
import { isHeldBusy, watchBusy } from "../lib/screen-busy.ts";

/** Whether another screen, or this one with other data, is on its way. */
function useScreenBusy(): boolean {
	const isLoading = useRouterState({ select: (state) => state.isLoading });
	const isHeld = useSyncExternalStore(watchBusy, isHeldBusy, () => false);
	// The server's HTML and the first render must match: until then it is the
	// `<body>` that says it (lib/app-ready.ts).
	return useAppStarted() && (isLoading || isHeld);
}

/**
 * The clinic layout's `<main>`: focusable by script only (the skip link, a
 * dialog whose opener is gone), and `aria-busy` while a screen loads, which
 * after a moment also draws the loading bar (styles.css). On its own, so that
 * a load does not render the whole layout again.
 */
export function ClinicMain({
	id,
	className,
	children,
}: {
	id: string;
	className: string;
	children: ReactNode;
}) {
	return (
		<main
			id={id}
			tabIndex={-1}
			aria-busy={useScreenBusy() || undefined}
			className={className}
		>
			{children}
		</main>
	);
}
