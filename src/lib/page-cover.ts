/*
 * Hiding the page while its account is in doubt. The session of the person who
 * opened it ended: whoever is at the device now may be someone else, and the
 * forms, lists and notices under the "sign in again" dialog can hold patient
 * data. It is all hidden (styles.css, `data-cover`), and stays mounted: a form
 * comes back as it was. An attribute, not something drawn on top: dialogs and
 * notices live outside the page's own tree, each over the other.
 */

/** Spread on the dialog that is seen while the page is covered. */
export const OVER_COVER = { "data-over-cover": "" };

/** Hides everything but the dialog marked `OVER_COVER`. */
export function coverPage(): void {
	const { dataset } = document.documentElement;
	dataset.cover ??= "page";
}

/** Shows the page again, unless it was covered for good. */
export function uncoverPage(): void {
	const { dataset } = document.documentElement;
	if (dataset.cover === "page") delete dataset.cover;
}

/**
 * Hides everything, at once and for good: the page is being replaced. If the
 * browser brings this very page back ("back"), it is loaded again.
 */
export function coverForGood(): void {
	document.documentElement.dataset.cover = "all";
	window.addEventListener("pageshow", (event) => {
		if (event.persisted) window.location.reload();
	});
}
