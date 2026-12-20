/** How long a print waits for the page's images before going ahead without them. */
const IMAGES_TIMEOUT_MS = 3000;

function loaded(image: HTMLImageElement): Promise<void> {
	if (image.complete) return Promise.resolve();
	return new Promise((resolve) => {
		image.addEventListener("load", () => resolve(), { once: true });
		image.addEventListener("error", () => resolve(), { once: true });
	});
}

/**
 * Resolves when every image under `root` has loaded or failed, or after a few
 * seconds: an image still on its way would be a blank box on paper.
 *
 * Example: `await imagesSettled(document)`.
 */
export async function imagesSettled(
	root: Pick<ParentNode, "querySelectorAll">,
	timeoutMs: number = IMAGES_TIMEOUT_MS,
): Promise<void> {
	const images = Array.from(root.querySelectorAll("img"));
	const timeout = new Promise<void>((resolve) => setTimeout(resolve, timeoutMs));
	await Promise.race([Promise.all(images.map(loaded)), timeout]);
}

/**
 * Opens the browser's print dialog (print or save as PDF) once the page's
 * images are in.
 *
 * Example: `<Button onClick={printPage}>Imprimir</Button>`.
 */
export async function printPage(): Promise<void> {
	await imagesSettled(document);
	window.print();
}
