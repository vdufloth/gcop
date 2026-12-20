import { createRouter as createTanStackRouter } from "@tanstack/react-router";
import { AppError } from "./components/app-error.tsx";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
	const router = createTanStackRouter({
		routeTree,
		scrollRestoration: true,
		defaultPreload: "intent",
		defaultPreloadStaleTime: 0,
		// Inside a clinic the error takes the screen's place, under the header and menu.
		defaultErrorComponent: AppError,
	});

	return router;
}

declare module "@tanstack/react-router" {
	interface Register {
		router: ReturnType<typeof getRouter>;
	}
}
