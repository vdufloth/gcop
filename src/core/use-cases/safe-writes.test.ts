import { beforeEach, describe, expect, it } from "vitest";
import {
	appointmentOf,
	type RevenueFixture,
	seedAppointment,
	seedRevenueFixture,
} from "../../test-support/revenue-fixtures.ts";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import { newId } from "../domain/id.ts";
import {
	createAppointment,
	getAppointment,
	listAppointments,
	updateAppointment,
} from "./appointments.ts";
import type { ClinicContext } from "./context.ts";
import { createPatient, getPatient, updatePatient } from "./patients.ts";
import { createPaymentMethod, setPaymentMethodActive } from "./payment-methods.ts";
import { listReceipts, registerReceipt, updateReceipt } from "./receipts.ts";
import { CHANGED_ELSEWHERE } from "./shared.ts";

let app: TestApp;
let context: ClinicContext;
let other: ClinicContext;
let mine: RevenueFixture;
let theirs: RevenueFixture;

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	other = await app.seedClinic("outra", "user-2");
	mine = await seedRevenueFixture(app, context);
	theirs = await seedRevenueFixture(app, other);
});

describe("creating twice with the same id", () => {
	it("gives one appointment and answers the same id", async () => {
		const input = { id: newId(), ...appointmentOf(mine) };
		const first = await createAppointment(app.repos, context, input);
		const again = await createAppointment(app.repos, context, {
			...input,
			amountCents: 1,
		});
		expect(again).toEqual(first);
		const month = await listAppointments(app.repos, context, { month: "2027-03" });
		expect(month.appointments.map((appointment) => appointment.amountCents)).toEqual([
			40_000,
		]);
	});

	it("gives one receipt and answers the same id and balance", async () => {
		const appointmentId = await seedAppointment(app, context, mine);
		const input = {
			id: newId(),
			appointmentId,
			date: "2027-03-10",
			amountCents: 10_000,
		};
		const first = await registerReceipt(app.repos, context, input);
		const again = await registerReceipt(app.repos, context, input);
		expect(again).toEqual(first);
		expect(first.settlement.receivedCents).toBe(10_000);
		const { receipts } = await getAppointment(app.repos, context, {
			id: appointmentId,
		});
		expect(receipts).toHaveLength(1);
	});

	it("refuses an id that belongs to another clinic", async () => {
		const foreignAppointmentId = await seedAppointment(app, other, theirs);
		await expect(
			createAppointment(app.repos, context, {
				id: foreignAppointmentId,
				...appointmentOf(mine),
			}),
		).rejects.toMatchObject({ code: "invalid" });
		const foreignReceipt = await registerReceipt(app.repos, other, {
			appointmentId: foreignAppointmentId,
			date: "2027-03-10",
			amountCents: 100,
		});
		const appointmentId = await seedAppointment(app, context, mine);
		await expect(
			registerReceipt(app.repos, context, {
				id: foreignReceipt.id,
				appointmentId,
				date: "2027-03-10",
				amountCents: 100,
			}),
		).rejects.toMatchObject({ code: "invalid" });
		expect(
			(await listAppointments(app.repos, context, { month: "2027-03" })).totals,
		).toMatchObject({ count: 1, receivedCents: 0 });
	});

	it("refuses an id that is not a UUID", async () => {
		await expect(
			createAppointment(app.repos, context, { id: "1", ...appointmentOf(mine) }),
		).rejects.toThrow("Registro inválido.");
	});
});

describe("recebido agora", () => {
	it("registers the receipt with the appointment, dated as the appointment", async () => {
		const { id: pixId } = await createPaymentMethod(app.repos, context, {
			name: "Pix",
		});
		const { id } = await createAppointment(app.repos, context, {
			...appointmentOf(mine),
			receivedNow: { amountCents: 40_000, paymentMethodId: pixId },
		});
		const detail = await getAppointment(app.repos, context, { id });
		expect(detail.appointment.settlement.status).toBe("paid");
		expect(detail.receipts).toMatchObject([
			{
				date: "2027-03-10",
				amountCents: 40_000,
				paymentMethodName: "Pix",
				terms: { partnerId: mine.partnerId, commissionRateBps: 4000 },
			},
		]);
	});

	it("saves neither when the receipt cannot be saved", async () => {
		const { id: pixId } = await createPaymentMethod(app.repos, context, {
			name: "Pix",
		});
		await setPaymentMethodActive(app.repos, context, { id: pixId, active: false });
		await expect(
			createAppointment(app.repos, context, {
				...appointmentOf(mine),
				receivedNow: { amountCents: 40_000, paymentMethodId: pixId },
			}),
		).rejects.toThrow("Essa forma de pagamento está inativa.");
		expect(
			(await listAppointments(app.repos, context, { month: "2027-03" })).appointments,
		).toEqual([]);
		await expect(
			createAppointment(app.repos, context, {
				...appointmentOf(mine),
				receivedNow: { amountCents: 0, paymentMethodId: null },
			}),
		).rejects.toThrow("O valor do recebimento deve ser maior que zero.");
	});

	it("does not register a second receipt when the create is repeated", async () => {
		const input = {
			id: newId(),
			...appointmentOf(mine),
			receivedNow: { id: newId(), amountCents: 15_000, paymentMethodId: null },
		};
		await createAppointment(app.repos, context, input);
		await createAppointment(app.repos, context, input);
		const march = await listReceipts(app.repos, context, { month: "2027-03" });
		expect(march.totals).toMatchObject({ count: 1, receivedCents: 15_000 });
	});
});

describe("editing over an old copy", () => {
	it("refuses the second of two edits of an appointment made from the same version", async () => {
		const id = await seedAppointment(app, context, mine);
		const edit = (amountCents: number) =>
			updateAppointment(app.repos, context, {
				id,
				version: 1,
				...appointmentOf(mine, { amountCents }),
			});
		await edit(50_000);
		await expect(edit(60_000)).rejects.toMatchObject({
			code: "conflict",
			message: CHANGED_ELSEWHERE,
		});
		const { appointment } = await getAppointment(app.repos, context, { id });
		expect(appointment).toMatchObject({ amountCents: 50_000, version: 2 });
	});

	it("refuses it for receipts", async () => {
		const appointmentId = await seedAppointment(app, context, mine);
		const { id } = await registerReceipt(app.repos, context, {
			appointmentId,
			date: "2027-03-10",
			amountCents: 10_000,
		});
		const edit = (amountCents: number) =>
			updateReceipt(app.repos, context, {
				id,
				version: 1,
				date: "2027-03-10",
				amountCents,
			});
		await edit(12_000);
		await expect(edit(13_000)).rejects.toThrow(CHANGED_ELSEWHERE);
		const { receipts } = await getAppointment(app.repos, context, {
			id: appointmentId,
		});
		expect(receipts).toMatchObject([{ amountCents: 12_000, version: 2 }]);
	});

	it("refuses it for patients", async () => {
		const created = await createPatient(app.repos, context, { name: "Paciente Novo" });
		if (created.status !== "created") throw new Error("Patient was not created");
		const edit = (notes: string) =>
			updatePatient(app.repos, context, {
				id: created.id,
				version: 1,
				name: "Paciente Novo",
				guardians: [],
				notes,
			});
		await edit("Primeira nota.");
		await expect(edit("Segunda nota.")).rejects.toThrow(CHANGED_ELSEWHERE);
		expect(await getPatient(app.repos, context, { id: created.id })).toMatchObject({
			notes: "Primeira nota.",
			version: 2,
		});
	});

	it("the repository itself writes nothing for a version that moved on", async () => {
		const id = await seedAppointment(app, context, mine);
		const stored = await app.repos.appointments.findById(context.clinic.id, id);
		if (!stored) throw new Error("The seeded appointment is missing");
		const { id: _id, taxRateBps: _tax, version, ...changes } = stored;
		expect(
			await app.repos.appointments.update(context.clinic.id, id, changes, version),
		).toBe(true);
		const stale = { ...changes, amountCents: 1 };
		expect(
			await app.repos.appointments.update(context.clinic.id, id, stale, version),
		).toBe(false);
		expect(
			(await app.repos.appointments.findById(context.clinic.id, id))?.amountCents,
		).toBe(40_000);
	});
});
