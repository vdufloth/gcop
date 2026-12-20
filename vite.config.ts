import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import { serviceWorker } from "./tools/service-worker-plugin.ts";

export default defineConfig({
	resolve: { tsconfigPaths: true },
	plugins: [nitro(), tailwindcss(), tanstackStart(), viteReact(), serviceWorker()],
});
