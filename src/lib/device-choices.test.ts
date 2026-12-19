import { describe, expect, it } from "vitest";
import {
	type ChoicesStorage,
	readEntryChoices,
	rememberEntryChoices,
} from "./device-choices.ts";

/** In-memory stand-in for `window.localStorage`. */
class FakeStorage implements ChoicesStorage {
	readonly items = new Map<string, string>();

	getItem(key: string): string | null {
		return this.items.get(key) ?? null;
	}

	setItem(key: string, value: string): void {
		this.items.set(key, value);
	}
}

/** A storage that refuses everything, as a blocked or full one does. */
class BrokenStorage implements ChoicesStorage {
	getItem(): string | null {
		throw new Error("storage blocked");
	}

	setItem(): void {
		throw new Error("storage full");
	}
}

const owner = { clinic: "exemplo", userId: "user-1" };

describe("entry choices kept on the device", () => {
	it("remembers partner, payment method and invoice, merging with what was kept", () => {
		const storage = new FakeStorage();
		rememberEntryChoices(storage, owner, { partnerId: "p1", hasInvoice: true });
		rememberEntryChoices(storage, owner, { paymentMethodId: "m1" });
		expect(readEntryChoices(storage, owner)).toEqual({
			partnerId: "p1",
			paymentMethodId: "m1",
			hasInvoice: true,
		});
	});

	it("keeps each clinic and user apart", () => {
		const storage = new FakeStorage();
		rememberEntryChoices(storage, owner, { partnerId: "p1" });
		expect(readEntryChoices(storage, { ...owner, clinic: "outra" })).toEqual({});
		expect(readEntryChoices(storage, { ...owner, userId: "user-2" })).toEqual({});
	});

	it("stores nothing but the three known fields", () => {
		const storage = new FakeStorage();
		const sneaky = { partnerId: "p1", patientName: "Paciente Teste" };
		rememberEntryChoices(storage, owner, sneaky);
		expect([...storage.items.values()]).toEqual(['{"partnerId":"p1"}']);
	});

	it("ignores what it did not write", () => {
		const storage = new FakeStorage();
		const key = "gcop:entry-choices:exemplo:user-1";
		storage.setItem(key, "not json");
		expect(readEntryChoices(storage, owner)).toEqual({});
		storage.setItem(key, '{"partnerId":7,"hasInvoice":"yes","paymentMethodId":"m1"}');
		expect(readEntryChoices(storage, owner)).toEqual({ paymentMethodId: "m1" });
	});

	it("works without a storage and with one that fails", () => {
		expect(readEntryChoices(null, owner)).toEqual({});
		rememberEntryChoices(null, owner, { partnerId: "p1" });
		const broken = new BrokenStorage();
		expect(readEntryChoices(broken, owner)).toEqual({});
		expect(() =>
			rememberEntryChoices(broken, owner, { partnerId: "p1" }),
		).not.toThrow();
	});
});
