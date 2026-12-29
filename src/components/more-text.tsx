import { useEffect, useRef, useState } from "react";
import { useIsCut } from "./use-is-cut.ts";

const CLAMPS = {
	3: "line-clamp-3 print:line-clamp-none",
	8: "line-clamp-8 print:line-clamp-none",
};

/**
 * A text that may be long, held to some lines with "Ver mais" when there is more
 * of it. The whole text is always on the page (a screen reader reads it all)
 * and goes whole to paper.
 *
 * Example: `<MoreText lines={8} about="anotação de 15/03/2027">{note.text}</MoreText>`.
 */
export function MoreText({
	lines,
	about,
	className = "",
	children,
}: {
	lines: keyof typeof CLAMPS;
	/** Tells this button from the others, for screen readers. */
	about: string;
	className?: string;
	children: string;
}) {
	const [open, setOpen] = useState(false);
	const { ref, isCut } = useIsCut<HTMLParagraphElement>(children, open);
	const button = useRef<HTMLButtonElement>(null);
	const wasOpen = useRef(false);

	// Closed from the end of a long text: the page got shorter above the button.
	useEffect(() => {
		if (wasOpen.current && !open) button.current?.scrollIntoView({ block: "nearest" });
		wasOpen.current = open;
	}, [open]);

	return (
		<div className="min-w-0">
			<p
				ref={ref}
				className={`wrap-anywhere ${open ? "" : CLAMPS[lines]} ${className}`}
			>
				{children}
			</p>
			{isCut ? (
				<button
					ref={button}
					type="button"
					aria-expanded={open}
					aria-label={`${open ? "Ver menos" : "Ver mais"}: ${about}`}
					onClick={() => setOpen(!open)}
					className="tap-height inline-flex items-center font-medium underline underline-offset-4 print:hidden"
				>
					{open ? "Ver menos" : "Ver mais"}
				</button>
			) : null}
		</div>
	);
}
