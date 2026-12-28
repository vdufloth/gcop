import { createMemoryHistory, type RouterHistory } from "@tanstack/react-router";
import { describe, expect, it, vi } from "vitest";
import {
	ignoreRefusedMoves,
	tellRefusedMoves,
	watchRefusedMoves,
} from "./refused-moves.ts";

type Listener = Parameters<RouterHistory["subscribe"]>[0];
type Location = RouterHistory["location"];

/** A history that announces what it is told to, as the browser's does. */
function announcing(first: Location) {
	const listeners: Listener[] = [];
	const history = {
		location: first,
		subscribe(listener: Listener) {
			listeners.push(listener);
			return () => {};
		},
	};
	const heard = vi.fn();
	ignoreRefusedMoves(history).subscribe(heard);
	return {
		heard,
		announce(location: Location, type: "BACK" | "FORWARD" | "REPLACE") {
			history.location = location;
			for (const listener of listeners) listener({ location, action: { type } });
		},
	};
}

const locationOf = (path: string) =>
	createMemoryHistory({ initialEntries: [path] }).location;

describe("ignoreRefusedMoves", () => {
	it("tells of the moves that happened, even to the same address", () => {
		const { heard, announce } = announcing(locationOf("/form"));
		announce(locationOf("/list"), "BACK");
		announce(locationOf("/form"), "FORWARD");
		announce(locationOf("/form"), "BACK");
		expect(heard).toHaveBeenCalledTimes(3);
	});

	it("says nothing of a refused one, each time it is tried", () => {
		const form = locationOf("/form");
		const { heard, announce } = announcing(form);
		announce(form, "BACK");
		announce(form, "BACK");
		expect(heard).not.toHaveBeenCalled();
		announce(form, "REPLACE");
		expect(heard).toHaveBeenCalledTimes(1);
	});
});

describe("tellRefusedMoves", () => {
	it("tells of a refusal, and not of a navigation a form let through", async () => {
		let blockerFn: Parameters<RouterHistory["block"]>[0]["blockerFn"] | undefined;
		const history = tellRefusedMoves({
			block: (blocker) => {
				blockerFn = blocker.blockerFn;
				return () => {};
			},
		});
		let isRefused = false;
		history.block({ blockerFn: () => isRefused });
		const heard = vi.fn();
		const stop = watchRefusedMoves(heard);
		const move = {
			currentLocation: locationOf("/form"),
			nextLocation: locationOf("/list"),
			action: "PUSH",
		} as const;

		expect(await blockerFn?.(move)).toBe(false);
		expect(heard).not.toHaveBeenCalled();
		isRefused = true;
		expect(await blockerFn?.(move)).toBe(true);
		expect(heard).toHaveBeenCalledTimes(1);
		stop();
		await blockerFn?.(move);
		expect(heard).toHaveBeenCalledTimes(1);
	});
});
