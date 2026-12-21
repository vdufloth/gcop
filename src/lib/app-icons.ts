/**
 * Addresses of the installed app's icons (`public/icons/`).
 *
 * Every page, the manifest, the offline page and the service worker ask for the
 * icons with `?v=<APP_ICON_VERSION>`. A CDN in front of the app (Cloudflare)
 * keeps static images by address, so changing the drawing alone would leave
 * the old copy served for hours, and the new service worker could even cache
 * it. **When the icons change, change this value** and the `?v=` in
 * `public/manifest.webmanifest` and `public/offline.html`; the build fails if
 * they disagree (`tools/service-worker-plugin.ts`).
 *
 * Example: `appIcon("favicon-32.png")` → `/icons/favicon-32.png?v=lavanda`.
 */
export const APP_ICON_VERSION = "lavanda";

export function appIcon(file: string): string {
	return `/icons/${file}?v=${APP_ICON_VERSION}`;
}
