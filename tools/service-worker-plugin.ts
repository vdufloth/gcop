/**
 * Writes `/sw.js` into the client build: the template `src/lib/service-worker.js`
 * with the list of files to cache and a version taken from them.
 *
 * - PRECACHE: every file of the client bundle under `assets/` (hashed JS and
 *   CSS, fonts), the icons, the manifest and the offline page. Nothing else may
 *   enter it (CLAUDE.md, "Privacidade").
 * - VERSION: a hash of those names, of the public files' contents and of the
 *   template, so every deploy that changes any of them gets a new cache and the
 *   old one is deleted.
 *
 * Only in `vite build`, only for the client environment; development has no
 * service worker.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Plugin } from "vite";
import { APP_ICON_VERSION, appIcon } from "../src/lib/app-icons.ts";

const TEMPLATE = resolve(import.meta.dirname, "../src/lib/service-worker.js");
const VERSION_MARK = "__GCOP_SW_VERSION__";
const PRECACHE_MARK = "/* __GCOP_SW_PRECACHE__ */ []";
/** Bundle files served from the cache: hashed names only. */
const BUNDLE_PREFIX = "assets/";
const BUNDLE_EXTENSIONS = /\.(js|css|woff2?|ttf|otf)$/;
/** Public files served from the cache, besides the icons folder. */
const PUBLIC_FILES = ["manifest.webmanifest", "offline.html", "offline.js"];
const ICONS_DIR = "icons";

/** The public files to cache, as paths relative to the public folder. */
function publicFilesToCache(publicDir: string): string[] {
	const icons = readdirSync(join(publicDir, ICONS_DIR))
		.filter((name) => /\.(png|svg)$/.test(name))
		.map((name) => `${ICONS_DIR}/${name}`);
	return [...PUBLIC_FILES, ...icons].sort();
}

/** Static files that name icons, and must name them with the current `?v=`. */
const FILES_NAMING_ICONS = ["manifest.webmanifest", "offline.html"];

/**
 * Fails the build when a static file asks for an icon without the current
 * `?v=` (`src/lib/app-icons.ts`): that copy would miss the service worker's
 * cache and could come back old from the CDN.
 */
function checkIconAddresses(publicDir: string): void {
	for (const file of FILES_NAMING_ICONS) {
		const text = readFileSync(join(publicDir, file), "utf8");
		for (const [address] of text.matchAll(/\/icons\/[\w.-]+(\?v=[\w-]+)?/g)) {
			if (address !== appIcon(address.slice("/icons/".length).split("?")[0])) {
				throw new Error(
					`${file} asks for ${address}; icons go with ?v=${APP_ICON_VERSION} (src/lib/app-icons.ts)`,
				);
			}
		}
	}
}

function fill(template: string, mark: string, value: string): string {
	if (!template.includes(mark)) {
		throw new Error(`service worker template lost its mark ${mark}`);
	}
	return template.replace(mark, value);
}

export function serviceWorker(): Plugin {
	return {
		name: "gcop:service-worker",
		apply: "build",
		applyToEnvironment: (environment) => environment.name === "client",
		generateBundle(_options, bundle) {
			const publicDir = this.environment.config.publicDir;
			const fromBundle = Object.keys(bundle)
				.filter((name) => name.startsWith(BUNDLE_PREFIX))
				.filter((name) => BUNDLE_EXTENSIONS.test(name))
				.sort();
			const fromPublic = publicFilesToCache(publicDir);
			const template = readFileSync(TEMPLATE, "utf8");

			// "\0" between the parts: two different lists never hash alike.
			const hash = createHash("sha256");
			hash.update(template);
			for (const name of fromBundle) hash.update(`\0${name}`);
			for (const name of fromPublic) {
				hash.update(`\0${name}\0`);
				hash.update(readFileSync(join(publicDir, name)));
			}
			const version = hash.digest("hex").slice(0, 16);

			checkIconAddresses(publicDir);
			const paths = [...fromBundle, ...fromPublic].map((name) =>
				name.startsWith(`${ICONS_DIR}/`)
					? appIcon(name.slice(ICONS_DIR.length + 1))
					: `/${name}`,
			);
			const source = fill(
				fill(template, VERSION_MARK, version),
				PRECACHE_MARK,
				JSON.stringify(paths),
			);
			this.emitFile({ type: "asset", fileName: "sw.js", source });
		},
	};
}
