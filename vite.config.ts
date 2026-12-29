import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import { serviceWorker } from "./tools/service-worker-plugin.ts";

/**
 * Static files that keep their address from one deploy to the next. A CDN in
 * front of the app (Cloudflare caches `.js` and `.html` by default) would serve
 * the previous deploy's copy for hours: phones would keep the old service
 * worker. `no-cache` makes the CDN pass them through and the browser ask again.
 * Hashed `/assets/` files and icons with `?v=` (`src/lib/app-icons.ts`) change
 * address instead.
 */
const REVALIDATE = { headers: { "cache-control": "no-cache" } };

/**
 * On every answer, for the static files: the server hands them out before the
 * app's entry, whose own headers (`src/server/security-headers.ts`) they never
 * get. It says nothing about caching, which stays as each file has it.
 */
const NO_SNIFFING = { headers: { "x-content-type-options": "nosniff" } };

export default defineConfig({
	resolve: { tsconfigPaths: true },
	plugins: [
		nitro({
			routeRules: {
				"/**": NO_SNIFFING,
				"/sw.js": REVALIDATE,
				"/manifest.webmanifest": REVALIDATE,
				"/offline.html": REVALIDATE,
				"/offline.js": REVALIDATE,
			},
		}),
		tailwindcss(),
		tanstackStart(),
		viteReact(),
		serviceWorker(),
	],
});
