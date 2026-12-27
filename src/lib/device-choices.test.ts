import { describe, expect, it } from "vitest";
import {
	type ChoicesStorage,
	readAppointmentChoices,
	readReportChoices,
	rememberAppointmentChoices,
	rememberReportChoices,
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

describe("appointment choices kept on the device", () => {
	it("remembers partner, payment method and invoice, merging with what was kept", () => {
		const storage = new FakeStorage();
		rememberAppointmentChoices(storage, owner, { partnerId: "p1", hasInvoice: true });
		rememberAppointmentChoices(storage, owner, { paymentMethodId: "m1" });
		expect(readAppointmentChoices(storage, owner)).toEqual({
			partnerId: "p1",
			paymentMethodId: "m1",
			hasInvoice: true,
		});
	});

	it("keeps each clinic and user apart", () => {
		const storage = new FakeStorage();
		rememberAppointmentChoices(storage, owner, { partnerId: "p1" });
		expect(readAppointmentChoices(storage, { ...owner, clinic: "outra" })).toEqual({});
		expect(readAppointmentChoices(storage, { ...owner, userId: "user-2" })).toEqual({});
	});

	it("stores nothing but the three known fields", () => {
		const storage = new FakeStorage();
		const sneaky = { partnerId: "p1", patientName: "Paciente Teste" };
		rememberAppointmentChoices(storage, owner, sneaky);
		expect([...storage.items.values()]).toEqual(['{"partnerId":"p1"}']);
	});

	it("ignores what it did not write", () => {
		const storage = new FakeStorage();
		const key = "gcop:entry-choices:exemplo:user-1";
		storage.setItem(key, "not json");
		expect(readAppointmentChoices(storage, owner)).toEqual({});
		storage.setItem(key, '{"partnerId":7,"hasInvoice":"yes","paymentMethodId":"m1"}');
		expect(readAppointmentChoices(storage, owner)).toEqual({ paymentMethodId: "m1" });
	});

	it("works without a storage and with one that fails", () => {
		expect(readAppointmentChoices(null, owner)).toEqual({});
		rememberAppointmentChoices(null, owner, { partnerId: "p1" });
		const broken = new BrokenStorage();
		expect(readAppointmentChoices(broken, owner)).toEqual({});
		expect(() =>
			rememberAppointmentChoices(broken, owner, { partnerId: "p1" }),
		).not.toThrow();
	});
});

describe("report choices", () => {
	const owner = { clinic: "exemplo", userId: "u1" };

	it("defaults to full names", () => {
		expect(readReportChoices(new FakeStorage(), owner)).toEqual({
			hidePatientNames: false,
		});
		expect(readReportChoices(null, owner)).toEqual({ hidePatientNames: false });
		expect(readReportChoices(new BrokenStorage(), owner)).toEqual({
			hidePatientNames: false,
		});
	});

	it("remembers the option per clinic and user, apart from the appointment choices", () => {
		const storage = new FakeStorage();
		rememberAppointmentChoices(storage, owner, { hasInvoice: true });
		rememberReportChoices(storage, owner, { hidePatientNames: true });

		expect(readReportChoices(storage, owner)).toEqual({ hidePatientNames: true });
		expect(readAppointmentChoices(storage, owner)).toEqual({ hasInvoice: true });
		expect(readReportChoices(storage, { ...owner, userId: "u2" })).toEqual({
			hidePatientNames: false,
		});

		rememberReportChoices(storage, owner, { hidePatientNames: false });
		expect(readReportChoices(storage, owner)).toEqual({ hidePatientNames: false });
	});

	it("reads anything it did not write as full names", () => {
		const storage = new FakeStorage();
		storage.setItem("gcop:report-choices:exemplo:u1", '{"hidePatientNames":"yes"}');
		expect(readReportChoices(storage, owner)).toEqual({ hidePatientNames: false });
		storage.setItem("gcop:report-choices:exemplo:u1", "not json");
		expect(readReportChoices(storage, owner)).toEqual({ hidePatientNames: false });
	});

	it("ignores a storage that refuses to write", () => {
		expect(() =>
			rememberReportChoices(new BrokenStorage(), owner, { hidePatientNames: true }),
		).not.toThrow();
	});
});
