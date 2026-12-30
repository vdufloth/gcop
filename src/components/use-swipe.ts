import { type HTMLAttributes, type PointerEvent, type RefObject, useRef } from "react";
import { type Drag, followOf, isSideways, swipeStep } from "../lib/swipe.ts";

/**
 * A click this soon after a drag is of the drag. Browsers seldom send one; later
 * on, or from the keyboard (`detail` 0), it is a person opening the card.
 */
const CLICK_OF_DRAG_MS = 300;

/** The finger on the element, and whether it is already dragging. */
interface Finger {
	pointerId: number;
	from: Drag;
	isDragging: boolean;
}

/**
 * A finger moved sideways over an element takes a step (`onStep`: -1 to the
 * right, 1 to the left). While it moves, `frame` has `data-dragging` and how
 * far to go with it in `--drag`, written straight on the element: a finger
 * renders nothing. The page still scrolls up and down (`SWIPES`, on the same
 * element), and the end of a drag is not a tap on what is under it. The mouse is left
 * alone: it needs something to click.
 *
 * Spread the answer on each element that takes the gesture.
 *
 * Example: `const swipe = useSwipe({ frame, canStep: (count) => count < 0, onStep: step })`,
 * then `<div className={SWIPES} {...swipe}>`.
 */
export function useSwipe({
	frame,
	canStep,
	onStep,
}: {
	frame: RefObject<HTMLElement | null>;
	canStep: (count: -1 | 1) => boolean;
	onStep: (count: -1 | 1) => void;
}): HTMLAttributes<HTMLElement> {
	const finger = useRef<Finger | null>(null);
	/** When the last drag ended (`timeStamp`); null after any other touch. */
	const draggedAt = useRef<number | null>(null);

	const draggedBy = (event: PointerEvent, { from }: Finger): Drag => ({
		x: event.clientX - from.x,
		y: event.clientY - from.y,
	});

	function letGo() {
		finger.current = null;
		frame.current?.removeAttribute("data-dragging");
		frame.current?.style.removeProperty("--drag");
	}

	return {
		onPointerDown(event) {
			draggedAt.current = null;
			if (event.pointerType === "mouse" || !event.isPrimary) return;
			finger.current = {
				pointerId: event.pointerId,
				from: { x: event.clientX, y: event.clientY },
				isDragging: false,
			};
		},
		onPointerMove(event) {
			const held = finger.current;
			if (held?.pointerId !== event.pointerId) return;
			const drag = draggedBy(event, held);
			if (!held.isDragging && !isSideways(drag)) return;
			held.isDragging = true;
			const follow = followOf(drag.x, canStep(drag.x > 0 ? -1 : 1));
			frame.current?.setAttribute("data-dragging", "");
			frame.current?.style.setProperty("--drag", `${follow}px`);
		},
		onPointerUp(event) {
			const held = finger.current;
			if (held?.pointerId !== event.pointerId) return;
			letGo();
			if (held.isDragging) draggedAt.current = event.timeStamp;
			const step = held.isDragging ? swipeStep(draggedBy(event, held).x) : 0;
			if (step !== 0 && canStep(step)) onStep(step);
		},
		// The browser took the finger over, to scroll or to zoom.
		onPointerCancel: letGo,
		onClickCapture(event) {
			const since = event.timeStamp - (draggedAt.current ?? Number.NEGATIVE_INFINITY);
			if (event.detail === 0 || since > CLICK_OF_DRAG_MS) return;
			event.preventDefault();
			event.stopPropagation();
		},
	};
}

/** On what takes the gesture: up and down, and pinching, stay with the browser. */
export const SWIPES = "touch-pan-y touch-pinch-zoom";
