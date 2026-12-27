import { beforeEach, describe, expect, it } from "vitest";
import {
	appointmentOf,
	type RevenueFixture,
	seedAppointment,
	seedInvoice,
	seedPatient,
	seedRevenueFixture,
} from "../../test-support/revenue-fixtures.ts";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import {
	createAppointment,
	getAppointment,
	listAppointments,
	listOpenAppointments,
	updateAppointment,
} from "./appointments.ts";
import type { ClinicContext } from "./context.ts";
import { createPatient } from "./patients.ts";
import { listReceipts, registerReceipt, updateReceipt } from "./receipts.ts";
import { getMonthlySummary } from "./summaries.ts";

let app: TestApp;
let context: ClinicContext;
let mine: RevenueFixture;

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	mine = await seedRevenueFixture(app, context);
});

async function receive(
	appointmentId: string,
	amountCents: number,
	date = "2027-03-10",
) {
	return registerReceipt(app.repos, context, { appointmentId, date, amountCents });
}

describe("bounds", () => {
	// TEST_NOW is 15/03/2027: dates go from 01/01/2000 to 15/03/2032.
	const OUT_OF_RANGE = "A data deve ficar entre 01/01/2000 e 15/03/2032.";

	it("accepts appointment dates from 2000 to five years ahead, and no others", async () => {
		const create = (date: string) =>
			createAppointment(app.repos, context, appointmentOf(mine, { date }));
		await expect(create("1999-12-31")).rejects.toThrow(OUT_OF_RANGE);
		await expect(create("2032-03-16")).rejects.toThrow(OUT_OF_RANGE);
		await expect(create("2000-01-01")).resolves.toBeDefined();
		const { id } = await create("2032-03-15");
		await expect(
			updateAppointment(app.repos, context, {
				id,
				version: 1,
				...appointmentOf(mine, { date: "0202-03-10" }),
			}),
		).rejects.toThrow(OUT_OF_RANGE);
	});

	it("applies the same range to receipts, new and edited", async () => {
		const appointmentId = await seedAppointment(app, context, mine);
		await expect(receive(appointmentId, 100, "20270-03-10")).rejects.toThrow(
			"Data inválida.",
		);
		await expect(receive(appointmentId, 100, "1999-01-01")).rejects.toThrow(
			OUT_OF_RANGE,
		);
		const { id } = await receive(appointmentId, 100);
		await expect(
			updateReceipt(app.repos, context, {
				id,
				version: 1,
				date: "2040-01-01",
				amountCents: 100,
			}),
		).rejects.toThrow(OUT_OF_RANGE);
	});

	it("caps every amount at R$ 10.000.000,00", async () => {
		const TOO_MUCH = "O valor máximo é R$\u00a010.000.000,00.";
		const max = 1_000_000_000;
		await expect(
			createAppointment(
				app.repos,
				context,
				appointmentOf(mine, { amountCents: max + 1 }),
			),
		).rejects.toThrow(TOO_MUCH);
		const appointmentId = await seedAppointment(app, context, mine, {
			amountCents: max,
			materialCents: max,
		});
		await expect(receive(appointmentId, max + 1)).rejects.toThrow(TOO_MUCH);
		await expect(
			createAppointment(app.repos, context, {
				...appointmentOf(mine),
				receivedNow: { amountCents: max + 1 },
			}),
		).rejects.toThrow(TOO_MUCH);
	});

	it("refuses a birth date before 1900", async () => {
		await expect(
			createPatient(app.repos, context, {
				name: "Paciente Antigo",
				birthDate: "1899-12-31",
			}),
		).rejects.toThrow("A data de nascimento não pode ser anterior a 1900.");
		await expect(
			createPatient(app.repos, context, {
				name: "Paciente Antigo",
				birthDate: "1900-01-01",
			}),
		).resolves.toMatchObject({ status: "created" });
	});

	it("refuses ids longer than a record id, with the field's own message when empty", async () => {
		await expect(
			createAppointment(
				app.repos,
				context,
				appointmentOf(mine, { patientId: "x".repeat(65) }),
			),
		).rejects.toThrow("Registro inválido.");
		await expect(
			createAppointment(app.repos, context, appointmentOf(mine, { patientId: "" })),
		).rejects.toThrow("Escolha o paciente.");
	});
});

describe("amounts against what was received", () => {
	it("accepts lowering an appointment below what was received and shows the excess", async () => {
		const id = await seedAppointment(app, context, mine);
		await receive(id, 30_000);
		await updateAppointment(app.repos, context, {
			id,
			version: 1,
			...appointmentOf(mine, { amountCents: 25_000 }),
		});
		const { appointment } = await getAppointment(app.repos, context, { id });
		expect(appointment.settlement).toEqual({
			receivedCents: 30_000,
			openCents: 0,
			overpaidCents: 5000,
			status: "paid",
		});
	});

	it("accepts editing a receipt above the appointment amount", async () => {
		const appointmentId = await seedAppointment(app, context, mine);
		const { id } = await receive(appointmentId, 10_000);
		const result = await updateReceipt(app.repos, context, {
			id,
			version: 1,
			date: "2027-03-10",
			amountCents: 45_000,
		});
		expect(result.settlement).toMatchObject({ openCents: 0, overpaidCents: 5000 });
	});

	it("sums only positive balances as open, in the list and in the summary", async () => {
		const overpaid = await seedAppointment(app, context, mine);
		await receive(overpaid, 45_000);
		await seedAppointment(app, context, mine, { amountCents: 10_000 });

		const { totals } = await listAppointments(app.repos, context, { month: "2027-03" });
		expect(totals).toMatchObject({ openCents: 10_000, overpaidCents: 5000 });
		const march = await getMonthlySummary(app.repos, context, { month: "2027-03" });
		expect(march).toMatchObject({
			openCents: 10_000,
			overpaidCents: 5000,
		});
	});

	it("rounds tax on each invoice, not on the total (3 × 8,25 at 6%)", async () => {
		const appointmentId = await seedAppointment(app, context, mine, {
			amountCents: 2475,
		});
		for (const day of ["01", "02", "03"]) {
			await seedInvoice(app, context, appointmentId, {
				issueDate: `2027-03-${day}`,
				amountCents: 825,
			});
		}
		// 8,25 × 6% = 0,495 → 0,50 each; 24,75 × 6% = 1,485 would be 1,49.
		const summary = await getMonthlySummary(app.repos, context, { month: "2027-03" });
		expect(summary.taxCents).toBe(150);
	});

	it("totals the month per payment method, largest first", async () => {
		const appointmentId = await seedAppointment(app, context, mine);
		await receive(appointmentId, 5000);
		await receive(appointmentId, 7000);
		const march = await listReceipts(app.repos, context, { month: "2027-03" });
		expect(march.byMethod).toEqual([
			{
				paymentMethodId: null,
				paymentMethodName: null,
				count: 2,
				receivedCents: 12_000,
			},
		]);
	});
});

describe("listOpenAppointments", () => {
	it("leaves out appointments paid exactly and overpaid ones", async () => {
		const exact = await seedAppointment(app, context, mine, { date: "2027-03-01" });
		await receive(exact, 40_000);
		const overpaid = await seedAppointment(app, context, mine, { date: "2027-03-02" });
		await receive(overpaid, 50_000);
		const partial = await seedAppointment(app, context, mine, { date: "2027-03-03" });
		await receive(partial, 15_000);
		const open = await seedAppointment(app, context, mine, { date: "2027-02-01" });

		const found = await listOpenAppointments(app.repos, context);
		expect(found.appointments.map((appointment) => appointment.id)).toEqual([
			open,
			partial,
		]);
		expect(found.total).toEqual({ count: 2, openCents: 65_000 });
	});

	it("cuts the list in the database and says there is more, also with a search", async () => {
		const joana = await seedPatient(app, context, "Joana Sebastião");
		for (const day of ["01", "02", "03"]) {
			await seedAppointment(app, context, mine, {
				patientId: joana,
				date: `2027-03-${day}`,
			});
		}
		await seedAppointment(app, context, mine);

		const firstTwo = await listOpenAppointments(app.repos, context, {
			query: "SEBASTIAO",
			limit: 2,
		});
		expect(firstTwo.appointments.map((appointment) => appointment.date)).toEqual([
			"2027-03-01",
			"2027-03-02",
		]);
		expect(firstTwo.hasMore).toBe(true);
		expect(firstTwo.total).toEqual({ count: 3, openCents: 120_000 });
		const all = await listOpenAppointments(app.repos, context, {
			query: "sebas",
			limit: 3,
		});
		expect(all.hasMore).toBe(false);
		const byPayer = await listOpenAppointments(app.repos, context, {
			query: "prefeitura",
		});
		expect(byPayer).toEqual({
			appointments: [],
			hasMore: false,
			total: { count: 0, openCents: 0 },
		});
	});
});

describe("listAppointments and listPayerAppointments", () => {
	it("ignores a partner the clinic does not have and says so", async () => {
		await seedAppointment(app, context, mine);
		const month = await listAppointments(app.repos, context, {
			month: "2027-03",
			partnerId: "nao-existe",
		});
		expect(month.partnerId).toBeNull();
		expect(month.appointments).toHaveLength(1);
		const known = await listAppointments(app.repos, context, {
			month: "2027-03",
			partnerId: mine.otherPartnerId,
		});
		expect(known).toMatchObject({ partnerId: mine.otherPartnerId, appointments: [] });
	});
});
