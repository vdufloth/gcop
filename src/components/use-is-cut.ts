import { type RefObject, useLayoutEffect, useRef, useState } from "react";

/**
 * Whether the text of an element goes past the lines it is held to
 * (`line-clamp-*`), at any width, for the screen to say that there is more.
 * `text` is what it holds: another one is measured again. `isWhole`: the lines
 * are let go for now; the answer stays as it was until they are held again.
 *
 * Example: `const { ref, isCut } = useIsCut<HTMLParagraphElement>(text)`.
 */
export function useIsCut<Element extends HTMLElement>(
	text: string,
	isWhole = false,
): { ref: RefObject<Element | null>; isCut: boolean } {
	const ref = useRef<Element>(null);
	const [isCut, setIsCut] = useState(false);
	// biome-ignore lint/correctness/useExhaustiveDependencies: another text in a box of the same size resizes nothing
	useLayoutEffect(() => {
		const element = ref.current;
		if (!element || isWhole) return;
		const measure = () => setIsCut(element.scrollHeight > element.clientHeight + 1);
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		// The theme's font may arrive later, and write more or less on each line.
		void document.fonts.ready.then(measure);
		return () => observer.disconnect();
	}, [text, isWhole]);
	return { ref, isCut };
}
