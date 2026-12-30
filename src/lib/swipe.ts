/*
 * What a finger moved sideways over a card means. Only the arithmetic: the
 * events are the component's (`components/use-swipe.ts`).
 */

/** How far a finger went since it touched the screen, in px. */
export interface Drag {
	x: number;
	y: number;
}

/** Less than this is still a tap. */
const TAP_PX = 8;
/** From here on, letting go turns the page. */
const TURN_PX = 36;
/** What follows the finger goes slower than it, and never far. */
const FOLLOWS = 0.45;
const FOLLOWS_AT_END = 0.1;
const FARTHEST_PX = 60;

/**
 * Whether the finger is going sideways: not a tap, nor the page being scrolled.
 *
 * Example: `isSideways({ x: 20, y: 5 })` → `true`; `isSideways({ x: 20, y: 40 })` → `false`.
 */
export function isSideways({ x, y }: Drag): boolean {
	return Math.abs(x) >= TAP_PX && Math.abs(x) > Math.abs(y);
}

/**
 * The step a finished drag asks for: to the right brings what is before, to the
 * left what comes next, and a short one nothing.
 *
 * Example: `swipeStep(50)` → `-1`; `swipeStep(-50)` → `1`; `swipeStep(20)` → `0`.
 */
export function swipeStep(x: number): -1 | 0 | 1 {
	if (Math.abs(x) < TURN_PX) return 0;
	return x > 0 ? -1 : 1;
}

/**
 * How far what is on the card goes with the finger, in px: almost nothing at
 * the end, where there is no step to that side.
 *
 * Example: `followOf(100, true)` → `45`; `followOf(100, false)` → `10`.
 */
export function followOf(x: number, canStep: boolean): number {
	const moved = x * (canStep ? FOLLOWS : FOLLOWS_AT_END);
	return Math.max(-FARTHEST_PX, Math.min(FARTHEST_PX, moved));
}
