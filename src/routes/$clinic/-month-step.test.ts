import { expect, it } from "vitest";
import { dotOf } from "./-month-step.tsx";

it("marks the last dot for the current month and keeps a month before in sight", () => {
	expect([0, 1, 2, 3, 4, 40].map(dotOf)).toEqual([4, 3, 2, 1, 1, 1]);
});
