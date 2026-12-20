import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "../routes/__root.tsx";
import { HOLD_INPUT_SCRIPT, STALLED_AFTER_MS, STALLED_BAR_ID } from "./app-ready.ts";

/*
 * The inline script runs before React, so it is tested against a stand-in
 * page: only what the script touches (listeners, the body's `aria-busy`, the
 * bar it adds).
 */

type Listener = (event: FakeEvent) => void;

interface FakeEvent {
	key?: string;
	target: unknown;
	defaultPrevented: boolean;
	preventDefault: () => void;
}

interface FakeElement {
	id: string;
	textContent: string;
	href: string;
	style: { cssText: string };
	children: FakeElement[];
	attributes: Record<string, string>;
	setAttribute: (name: string, value: string) => void;
	appendChild: (child: FakeElement) => void;
}

function element(): FakeElement {
	const self: FakeElement = {
		id: "",
		textContent: "",
		href: "",
		style: { cssText: "" },
		children: [],
		attributes: {},
		setAttribute: (name, value) => {
			self.attributes[name] = value;
		},
		appendChild: (child) => {
			self.children.push(child);
		},
	};
	return self;
}

function fakePage() {
	const listeners: Record<string, Listener[]> = {};
	let busy = true;
	const body = {
		...element(),
		getAttribute: (name: string) => (name === "aria-busy" && busy ? "true" : null),
	};
	const document = {
		body,
		addEventListener: (type: string, listener: Listener, capture: boolean) => {
			expect(capture).toBe(true);
			listeners[type] = [...(listeners[type] ?? []), listener];
		},
		getElementById: (id: string) => body.children.find((child) => child.id === id),
		createElement: () => element(),
	};
	new Function("document", "location", HOLD_INPUT_SCRIPT)(document, {
		href: "https://gcop.example/exemplo",
	});

	return {
		body,
		start: () => {
			busy = false;
		},
		/** Dispatches an event; true when the script cancelled it. */
		fire(type: string, event: { key?: string; target?: unknown } = {}): boolean {
			const fake: FakeEvent = {
				target: event.target ?? field,
				key: event.key,
				defaultPrevented: false,
				preventDefault() {
					fake.defaultPrevented = true;
				},
			};
			for (const listener of listeners[type] ?? []) listener(fake);
			return fake.defaultPrevented;
		},
	};
}

/** A form control: `closest` finds it for the control selector. */
const field = {
	closest: (selector: string) => (selector.includes("select") ? {} : null),
};
/** Something else on the page (a paragraph, a link). */
const text = { closest: () => null };

describe("HOLD_INPUT_SCRIPT", () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	it("holds a form submit while the page is busy and lets it go after", () => {
		const page = fakePage();
		expect(page.fire("submit")).toBe(true);
		page.start();
		expect(page.fire("submit")).toBe(false);
	});

	it("refuses keys and typing in form controls while busy, except Tab", () => {
		const page = fakePage();
		expect(page.fire("keydown", { key: "ArrowUp" })).toBe(true);
		expect(page.fire("keydown", { key: "Enter" })).toBe(true);
		expect(page.fire("beforeinput")).toBe(true);
		expect(page.fire("keydown", { key: "Tab" })).toBe(false);
		// Outside a control (a link, the page), keys work as usual.
		expect(page.fire("keydown", { key: "Enter", target: text })).toBe(false);

		page.start();
		expect(page.fire("keydown", { key: "ArrowUp" })).toBe(false);
		expect(page.fire("beforeinput")).toBe(false);
	});

	it("offers a reload when the app has not started after a while", () => {
		const page = fakePage();
		vi.advanceTimersByTime(STALLED_AFTER_MS - 1);
		expect(page.body.children).toEqual([]);

		vi.advanceTimersByTime(1);
		const [bar] = page.body.children;
		expect(bar?.id).toBe(STALLED_BAR_ID);
		expect(bar?.attributes.role).toBe("alert");
		expect(bar?.children.map((child) => child.textContent)).toEqual([
			"O app não terminou de carregar.",
			"Recarregar",
		]);
		expect(bar?.children[1]?.href).toBe("https://gcop.example/exemplo");
	});

	it("shows nothing when the app started in time", () => {
		const page = fakePage();
		page.start();
		vi.advanceTimersByTime(STALLED_AFTER_MS);
		expect(page.body.children).toEqual([]);
	});
});

describe("the root page head", () => {
	it("carries the script inline", () => {
		const head = Route.options.head?.({ matches: [] } as never);
		const scripts = (head as { scripts?: { children?: string }[] } | undefined)
			?.scripts;
		expect(scripts?.map((script) => script.children)).toContain(HOLD_INPUT_SCRIPT);
	});
});
