import { X } from "lucide-react";
import { type ReactNode, useRef } from "react";
import {
	Sheet,
	SheetClose,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "./ui/sheet.tsx";
import { useBackToClose } from "./use-back-to-close.ts";
import { useMoreBelow } from "./use-more-below.ts";
import { useReturnFocus } from "./use-return-focus.ts";
import { focusScreenTitle } from "./use-screen-focus.ts";
import { useToastsAway } from "./use-toasts-away.ts";

/** How something inside the sheet closes it. */
export interface SheetExits {
	/** A destination was chosen: focus goes to the new screen, not to the trigger. */
	leave: () => void;
	/** Just closes: focus goes back to the trigger. */
	close: () => void;
}

/**
 * A sheet that comes up from the bottom bar, opened by its own trigger, with
 * the close button named in Portuguese (the generated one says "Close"). The
 * browser's "back" closes it and stays on the page (`useBackToClose`).
 *
 * Example: `<BottomSheet title="Mais" trigger={<SheetTrigger>Mais</SheetTrigger>}>
 * {({ leave }) => <Link to="…" onClick={leave}>…</Link>}</BottomSheet>`.
 */
export function BottomSheet({
	title,
	description,
	trigger,
	children,
}: {
	title: string;
	description?: string;
	/** A `SheetTrigger`. */
	trigger: ReactNode;
	children: (exits: SheetExits) => ReactNode;
}) {
	const { open, closing, onOpenChange, onClickCapture } = useBackToClose();
	useToastsAway(open);
	const leaving = useRef(false);
	// Only its start: a form opened from here then knows the way back to the trigger.
	const { handlers, forget } = useReturnFocus();
	const close = () => onOpenChange(false);
	const leave = () => {
		leaving.current = true;
		close();
	};
	return (
		<Sheet open={open} onOpenChange={onOpenChange}>
			{trigger}
			<SheetContent
				side="bottom"
				className="max-h-[85dvh] gap-0 overflow-hidden rounded-t-3xl pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]"
				showCloseButton={false}
				// A second tap while it goes away would press what is under the finger.
				inert={closing}
				onClickCapture={onClickCapture}
				{...(description ? {} : { "aria-describedby": undefined })}
				onOpenAutoFocus={(event) => {
					leaving.current = false;
					handlers.onOpenAutoFocus(event);
				}}
				onCloseAutoFocus={(event) => {
					forget();
					if (!leaving.current) return;
					event.preventDefault();
					focusScreenTitle();
				}}
			>
				<SheetClose className="absolute top-2 right-2 flex size-11 items-center justify-center rounded-md opacity-70 outline-none hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-[3px] focus-visible:ring-ring/50">
					<X aria-hidden="true" className="size-5" />
					<span className="sr-only">Fechar</span>
				</SheetClose>
				<SheetHeader className="shrink-0 pr-14">
					<SheetTitle className="text-lg">{title}</SheetTitle>
					{description ? <SheetDescription>{description}</SheetDescription> : null}
				</SheetHeader>
				<SheetBody>{children({ leave, close })}</SheetBody>
			</SheetContent>
		</Sheet>
	);
}

/**
 * What the sheet holds, scrolling under the title and the X when it does not
 * fit, with a fade at the foot while there is more below. A phone lying on its
 * side has little height and a lot of width: two columns.
 */
function SheetBody({ children }: { children: ReactNode }) {
	const area = useRef<HTMLDivElement>(null);
	const hasMore = useMoreBelow(area);
	return (
		<div className="relative flex min-h-0 flex-col">
			<div ref={area} className="scroll-pb-14 overflow-y-auto overscroll-contain">
				<div className="flex flex-col px-2 pb-4 [@media(max-height:30rem)_and_(min-width:35rem)]:grid [@media(max-height:30rem)_and_(min-width:35rem)]:grid-cols-2">
					{children}
				</div>
			</div>
			<div
				aria-hidden="true"
				className={`pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-background to-transparent transition-opacity motion-reduce:transition-none ${hasMore ? "" : "opacity-0"}`}
			/>
		</div>
	);
}

export { SheetTrigger as BottomSheetTrigger };
