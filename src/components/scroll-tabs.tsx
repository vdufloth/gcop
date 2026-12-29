import { ChevronLeft, ChevronRight } from "lucide-react";
import { type ComponentProps, useCallback, useEffect, useRef, useState } from "react";
import { TabsContent, TabsList } from "./ui/tabs.tsx";

/** Which sides of the row still have tabs out of sight. */
interface Overflow {
	before: boolean;
	after: boolean;
}

const NONE: Overflow = { before: false, after: false };

/** The width of the fade over each edge (`w-10`). */
const FADE_PX = 40;

function overflowOf(row: HTMLElement): Overflow {
	const end = row.scrollWidth - row.clientWidth;
	return { before: row.scrollLeft > 1, after: row.scrollLeft < end - 1 };
}

/**
 * The row of tabs, in one line that scrolls sideways when it does not fit (a
 * phone at 360 px), with a fade and an arrow on the side that has more tabs:
 * the arrow scrolls that way. The chosen tab is brought into view. On a phone
 * and on any touch screen the tabs are 44 px tall, to be tapped; wide screens
 * with a mouse keep shadcn's 36 px.
 *
 * Example: `<Tabs value={tab}><ScrollTabsList aria-label="Situação">…</ScrollTabsList></Tabs>`.
 */
export function ScrollTabsList({
	className = "",
	children,
	...props
}: ComponentProps<typeof TabsList>) {
	const row = useRef<HTMLDivElement>(null);
	const [overflow, setOverflow] = useState<Overflow>(NONE);

	const measure = useCallback(() => {
		if (row.current) setOverflow(overflowOf(row.current));
	}, []);

	useEffect(() => {
		const element = row.current;
		if (!element) return;
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		// Radix focuses a tab by script when it is pressed, which the browser
		// takes for keyboard focus and rings; the row remembers how it was last
		// used, and the ring shows for the keyboard only (styles.css).
		const byPointer = () => {
			element.dataset.pointer = "";
		};
		const byKey = () => {
			delete element.dataset.pointer;
		};
		element.addEventListener("pointerdown", byPointer);
		element.addEventListener("keydown", byKey);
		// The chosen tab, when it starts out of sight (an address with `?tab=`).
		element
			.querySelector<HTMLElement>('[data-state="active"]')
			?.scrollIntoView({ block: "nearest", inline: "nearest" });
		return () => {
			observer.disconnect();
			element.removeEventListener("pointerdown", byPointer);
			element.removeEventListener("keydown", byKey);
		};
	}, [measure]);

	/** Brings the next tab hidden on that side fully into view, clear of the fade. */
	function reveal(direction: -1 | 1) {
		const element = row.current;
		if (!element) return;
		const view = element.getBoundingClientRect();
		// The part of the row not under a fade; a pixel of slack for rounding.
		const start = view.left + FADE_PX - 1;
		const end = view.right - FADE_PX + 1;
		const tabs = [...element.querySelectorAll<HTMLElement>('[role="tab"]')];
		const hidden =
			direction === 1
				? tabs.find((tab) => tab.getBoundingClientRect().right > end)
				: [...tabs].reverse().find((tab) => tab.getBoundingClientRect().left < start);
		if (!hidden) return;
		const box = hidden.getBoundingClientRect();
		const left = direction === 1 ? box.right - end + 1 : box.left - start - 1;
		element.scrollBy({ left, behavior: "smooth" });
	}

	return (
		<div className="relative">
			<div
				ref={row}
				className="overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
				// A tab reached with the keyboard scrolls into view by itself (focus).
				onScroll={measure}
			>
				<TabsList
					className={`h-auto! min-w-full justify-start p-1 sm:min-w-0 sm:pointer-fine:h-9! sm:pointer-fine:p-[3px] [&>[role=tab]]:min-h-11 [&>[role=tab]]:flex-none [&>[role=tab]]:px-3 sm:pointer-fine:[&>[role=tab]]:min-h-0 ${className}`}
					{...props}
				>
					{children}
				</TabsList>
			</div>
			{overflow.before ? <ScrollHint side="before" onClick={() => reveal(-1)} /> : null}
			{overflow.after ? <ScrollHint side="after" onClick={() => reveal(1)} /> : null}
		</div>
	);
}

/**
 * The fade over the edge of the row, in the tabs' own grey, with an arrow at
 * the very edge. Only the arrow takes a tap: the fade lets it through to a tab
 * half under it. A mouse and touch aid only: the keyboard moves between tabs
 * with the arrow keys already.
 */
function ScrollHint({
	side,
	onClick,
}: {
	side: "before" | "after";
	onClick: () => void;
}) {
	const before = side === "before";
	const Icon = before ? ChevronLeft : ChevronRight;
	return (
		<div
			aria-hidden="true"
			className={`pointer-events-none absolute inset-y-0 flex w-10 items-stretch ${
				before
					? "left-0 justify-start rounded-l-lg bg-gradient-to-r from-muted from-40% to-transparent"
					: "right-0 justify-end rounded-r-lg bg-gradient-to-l from-muted from-40% to-transparent"
			}`}
		>
			<button
				type="button"
				tabIndex={-1}
				onClick={onClick}
				className="pointer-events-auto flex w-6 items-center justify-center text-muted-foreground"
			>
				<Icon className="size-5" />
			</button>
		</div>
	);
}

/**
 * A tab's panel, without the tab stop Radix gives it: the panels start with
 * their own links and buttons, and an extra stop with no visible focus only
 * made Tab seem to get lost. Use it instead of `TabsContent`.
 *
 * Example: `<TabPanel value="partners">…</TabPanel>`.
 */
export function TabPanel(props: ComponentProps<typeof TabsContent>) {
	return <TabsContent tabIndex={-1} {...props} />;
}
