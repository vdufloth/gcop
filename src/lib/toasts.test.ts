import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** The library's side: what it has on screen, by id. */
const library = vi.hoisted(() => {
	const up = new Map<
		string,
		{ message: string; duration?: number; press?: () => void }
	>();
	const known = new Set<string>();
	const forget = (id: string) => {
		known.delete(id);
		up.delete(id);
	};
	interface Given {
		id: string;
		duration?: number;
		action?: { onClick: () => void };
	}
	const add = (message: string, { id, duration, action }: Given) => {
		known.add(id);
		// Drawn a moment later, like the real one; a dismissal before that is lost.
		setTimeout(() => up.set(id, { message, duration, press: action?.onClick }));
	};
	return {
		up,
		/** Time is over for everything on screen. */
		expire: () => {
			vi.advanceTimersByTime(1);
			for (const id of [...known]) forget(id);
		},
		toast: {
			success: add,
			error: add,
			warning: add,
			dismiss: forget,
			getToasts: () => [...known].map((id) => ({ id })),
		},
	};
});
vi.mock("sonner", () => ({ toast: library.toast }));

import { ACTION_MS, coverToasts, toast } from "./toasts.ts";

/** What is on the screen, once everything asked for was drawn or taken off. */
const onScreen = () => {
	vi.advanceTimersByTime(20);
	return [...library.up.values()];
};
const messages = () => onScreen().map(({ message }) => message);
const undo = { action: { label: "Desfazer", onClick: () => undefined } };

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
	toast.dismiss();
	vi.runAllTimers();
	vi.useRealTimers();
});

describe("toasts and dialogs", () => {
	it("gives a notice with an action more time", () => {
		toast.success("Feito.", undo);
		toast.success("Salvo.");
		expect(onScreen().map(({ duration }) => duration)).toEqual([ACTION_MS, undefined]);
	});

	it("brings back what can still be used, not a plain success", () => {
		toast.success("Salvo.");
		toast.success("Marcado.", undo);
		toast.error("Falhou.");
		const uncover = coverToasts();
		expect(messages()).toEqual([]);
		uncover();
		vi.runAllTimers();
		expect(messages()).toEqual(["Marcado.", "Falhou."]);
	});

	it("does not bring back what had already gone by itself", () => {
		toast.success("Marcado.", undo);
		library.expire();
		coverToasts()();
		vi.runAllTimers();
		expect(messages()).toEqual([]);
	});

	it("holds what is said meanwhile until the last dialog closes", () => {
		const first = coverToasts();
		toast.success("Recebimento registrado.");
		const second = coverToasts();
		first();
		first();
		vi.runAllTimers();
		expect(messages()).toEqual([]);
		second();
		vi.runAllTimers();
		expect(messages()).toEqual(["Recebimento registrado."]);
	});

	it("does not flash between two dialogs", () => {
		toast.success("Marcado.", undo);
		coverToasts()();
		const second = coverToasts();
		vi.runAllTimers();
		expect(messages()).toEqual([]);
		second();
		vi.runAllTimers();
		expect(messages()).toEqual(["Marcado."]);
	});

	it("dismisses a notice wherever it is", () => {
		const id = toast.success("Marcado.", undo);
		const uncover = coverToasts();
		toast.dismiss(id);
		uncover();
		vi.runAllTimers();
		expect(messages()).toEqual([]);
	});

	it("does not bring back one that was already used", () => {
		const onClick = vi.fn(() => void coverToasts()());
		toast.success("Marcado.", { action: { label: "Desfazer", onClick } });
		onScreen()[0]?.press?.();
		library.expire();
		vi.runAllTimers();
		expect(onClick).toHaveBeenCalledOnce();
		expect(messages()).toEqual([]);
	});

	it("takes away the “Desfazer” of one record, shown or waiting", () => {
		toast.success("A.", { ...undo, undoes: "a" });
		toast.success("B.", { ...undo, undoes: "b" });
		toast.dismissUndo("a");
		expect(messages()).toEqual(["B."]);
		const uncover = coverToasts();
		toast.success("C.", undo);
		toast.dismissUndo("b");
		uncover();
		vi.runAllTimers();
		expect(messages()).toEqual(["C."]);
	});
});
