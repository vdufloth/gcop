// @ts-check
/// <reference lib="webworker" />
/*
 * The service worker of the installed app, served as `/sw.js`.
 *
 * This file is a template: the build (tools/service-worker-plugin.ts) fills
 * VERSION and PRECACHE and writes the result to the client output. It never
 * runs in development.
 *
 * Privacy rule (CLAUDE.md, "Privacidade"): the cache holds only the files
 * listed in PRECACHE, fixed at build time: the hashed JS and CSS, fonts, the
 * icons, the manifest and the offline page (with its script). Nothing is added at run time
 * (there is no `cache.put`), so no page of a clinic, no server-function or
 * `/api` answer and no clinic logo is ever kept on the device.
 *
 * - Pages (navigations) always come from the network; without connection the
 *   offline page answers in their place. Nothing is queued to send later.
 * - A file of PRECACHE comes from the cache, falling back to the network.
 * - Every other request goes to the network untouched.
 * - A new build has another VERSION, so another cache: on activation every
 *   other cache is deleted and the new worker takes over the open pages.
 */

/** The worker's global scope (the DOM types of the project call it `Window`). */
const worker = /** @type {ServiceWorkerGlobalScope} */ (/** @type {unknown} */ (self));

const VERSION = "__GCOP_SW_VERSION__";
/** @type {string[]} */
const PRECACHE = /* __GCOP_SW_PRECACHE__ */ [];

const CACHE = `gcop-static-${VERSION}`;
const OFFLINE_PAGE = "/offline.html";
/** Files of the build whose names carry a hash of their content. */
const HASHED_PREFIX = "/assets/";
const PRECACHED = new Set(PRECACHE);

/** @param {ExtendableEvent} event */
function onInstall(event) {
	event.waitUntil(
		(async () => {
			const cache = await caches.open(CACHE);
			// Hashed files never change under the same name: the HTTP cache may
			// answer them. The others (icons, manifest, offline page) come straight
			// from the server, never as an old copy.
			await cache.addAll(
				PRECACHE.map((path) =>
					path.startsWith(HASHED_PREFIX)
						? new Request(path)
						: new Request(path, { cache: "reload" }),
				),
			);
			await worker.skipWaiting();
		})(),
	);
}

/** @param {ExtendableEvent} event */
function onActivate(event) {
	event.waitUntil(
		(async () => {
			const names = await caches.keys();
			await Promise.all(
				names.filter((name) => name !== CACHE).map((name) => caches.delete(name)),
			);
			if (worker.registration.navigationPreload) {
				await worker.registration.navigationPreload.enable();
			}
			await worker.clients.claim();
		})(),
	);
}

/** @param {FetchEvent} event */
async function openPage(event) {
	try {
		const preloaded = await event.preloadResponse;
		if (preloaded) return preloaded;
		return await fetch(event.request);
	} catch {
		const offline = await caches.match(OFFLINE_PAGE, { cacheName: CACHE });
		return offline ?? Response.error();
	}
}

/** @param {Request} request */
async function staticFile(request) {
	const cached = await caches.match(request, { cacheName: CACHE });
	return cached ?? fetch(request);
}

/** @param {FetchEvent} event */
function onFetch(event) {
	const request = event.request;
	if (request.method !== "GET") return;
	const url = new URL(request.url);
	if (url.origin !== worker.location.origin) return;
	if (request.mode === "navigate") {
		event.respondWith(openPage(event));
		return;
	}
	// Whole, query included: the list has the icons with their `?v=`, and the same
	// path with any other query is another file, never answered from here.
	if (PRECACHED.has(url.pathname + url.search)) {
		event.respondWith(staticFile(request));
	}
}

worker.addEventListener("install", onInstall);
worker.addEventListener("activate", onActivate);
worker.addEventListener("fetch", onFetch);
