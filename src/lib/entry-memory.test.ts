import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	entryOf,
	forgetAt,
	forgetEntries,
	MAX_ENTRIES,
	rememberAt,
	rememberedAt,
} from "./entry-memory.ts";

describe("entry memory in a browser", () => {
	beforeEach(() => vi.stubGlobal("window", {}));
	afterEach(() => {
		forgetEntries();
		vi.unstubAllGlobals();
	});

	it("keeps each slot of each entry apart", () => {
		rememberAt("a", "rows", 150);
		rememberAt("a", "name", "teste");
		rememberAt("b", "rows", 100);
		expect(rememberedAt("a", "rows")).toBe(150);
		expect(rememberedAt("a", "name")).toBe("teste");
		expect(rememberedAt("b", "rows")).toBe(100);
		expect(rememberedAt("b", "name")).toBeUndefined();
		forgetAt("a", "rows");
		expect(rememberedAt("a", "rows")).toBeUndefined();
		expect(rememberedAt("a", "name")).toBe("teste");
	});

	it("drops the entry left longest ago, and everything on 'Sair'", () => {
		rememberAt("first", "rows", 1);
		for (let index = 1; index < MAX_ENTRIES; index += 1) {
			rememberAt(`e${index}`, "rows", index);
		}
		// Left again: no longer the oldest.
		rememberAt("first", "rows", 2);
		rememberAt("last", "rows", 3);
		expect(rememberedAt("first", "rows")).toBe(2);
		expect(rememberedAt("e1", "rows")).toBeUndefined();
		forgetEntries();
		expect(rememberedAt("last", "rows")).toBeUndefined();
	});
});

it("keeps nothing on the server", () => {
	rememberAt("a", "name", "teste");
	expect(rememberedAt("a", "name")).toBeUndefined();
});

it("tells an entry by the router's key, or by its address without one", () => {
	expect(entryOf({ href: "/exemplo", state: { __TSR_key: "k1" } })).toBe("k1");
	expect(entryOf({ href: "/exemplo", state: {} })).toBe("/exemplo");
});
