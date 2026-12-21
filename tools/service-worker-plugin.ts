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

			const paths = [...fromBundle, ...fromPublic].map((name) => `/${name}`);
			const source = fill(
				fill(template, VERSION_MARK, version),
				PRECACHE_MARK,
				JSON.stringify(paths),
			);
			this.emitFile({ type: "asset", fileName: "sw.js", source });
		},
	};
}
