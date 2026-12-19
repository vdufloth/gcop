import { beforeEach, describe, expect, it } from "vitest";
import {
	appointmentOf,
	type RevenueFixture,
	seedAppointment,
	seedPatient,
	seedRevenueFixture,
} from "../../test-support/revenue-fixtures.ts";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import type { ClinicContext } from "./context.ts";
import {
	createEntry,
	getEntry,
	listEntries,
	listOpenEntries,
	listPayerEntries,
	updateEntry,
} from "./entries.ts";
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

async function receive(entryId: string, amountCents: number, date = "2027-03-10") {
	return registerReceipt(app.repos, context, { entryId, date, amountCents });
}

describe("bounds", () => {
	// TEST_NOW is 15/03/2027: dates go from 01/01/2000 to 15/03/2032.
	const OUT_OF_RANGE = "A data deve ficar entre 01/01/2000 e 15/03/2032.";

	it("accepts entry dates from 2000 to five years ahead, and no others", async () => {
		const create = (date: string) =>
			createEntry(app.repos, context, appointmentOf(mine, { date }));
		await expect(create("1999-12-31")).rejects.toThrow(OUT_OF_RANGE);
		await expect(create("2032-03-16")).rejects.toThrow(OUT_OF_RANGE);
		await expect(create("2000-01-01")).resolves.toBeDefined();
		const { id } = await create("2032-03-15");
		await expect(
			updateEntry(app.repos, context, {
				id,
				version: 1,
				...appointmentOf(mine, { date: "0202-03-10" }),
			}),
		).rejects.toThrow(OUT_OF_RANGE);
	});

	it("applies the same range to receipts, new and edited", async () => {
		const entryId = await seedAppointment(app, context, mine);
		await expect(receive(entryId, 100, "20270-03-10")).rejects.toThrow(
			"Data inválida.",
		);
		await expect(receive(entryId, 100, "1999-01-01")).rejects.toThrow(OUT_OF_RANGE);
		const { id } = await receive(entryId, 100);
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
			createEntry(app.repos, context, appointmentOf(mine, { amountCents: max + 1 })),
		).rejects.toThrow(TOO_MUCH);
		const entryId = await seedAppointment(app, context, mine, {
			amountCents: max,
			materialCents: max,
		});
		await expect(receive(entryId, max + 1)).rejects.toThrow(TOO_MUCH);
		await expect(
			createEntry(app.repos, context, {
				...appointmentOf(mine),
				receivedNow: { amountCents: max + 1 },
			}),
		).rejects.toThrow(TOO_MUCH);
	});

	it("caps the contracted time at 31 days", async () => {
		const contract = (durationMinutes: number) =>
			createEntry(app.repos, context, {
				kind: "contract",
				date: "2027-03-10",
				payerId: mine.payerId,
				amountCents: 100_000,
				hasInvoice: false,
				durationMinutes,
			});
		await expect(contract(44_641)).rejects.toThrow("A duração máxima é de 744 horas");
		await expect(contract(44_640)).resolves.toBeDefined();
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
			createEntry(
				app.repos,
				context,
				appointmentOf(mine, { patientId: "x".repeat(65) }),
			),
		).rejects.toThrow("Registro inválido.");
		await expect(
			createEntry(app.repos, context, appointmentOf(mine, { patientId: "" })),
		).rejects.toThrow("Escolha o paciente.");
	});
});

describe("amounts against what was received", () => {
	it("accepts lowering an entry below what was received and shows the excess", async () => {
		const id = await seedAppointment(app, context, mine);
		await receive(id, 30_000);
		await updateEntry(app.repos, context, {
			id,
			version: 1,
			...appointmentOf(mine, { amountCents: 25_000 }),
		});
		const { entry } = await getEntry(app.repos, context, { id });
		expect(entry.settlement).toEqual({
			receivedCents: 30_000,
			openCents: 0,
			overpaidCents: 5000,
			status: "paid",
		});
	});

	it("accepts editing a receipt above the entry amount", async () => {
		const entryId = await seedAppointment(app, context, mine);
		const { id } = await receive(entryId, 10_000);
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

		const { totals } = await listEntries(app.repos, context, { month: "2027-03" });
		expect(totals).toMatchObject({ openCents: 10_000, overpaidCents: 5000 });
		const march = await getMonthlySummary(app.repos, context, { month: "2027-03" });
		expect(march).toMatchObject({
			openCents: 10_000,
			overpaidCents: 5000,
			// What the spreadsheet called "em aberto": 500,00 billed − 450,00 received.
			nettedOpenCents: 5000,
		});
	});

	it("rounds tax on each receipt, not on the total (3 × 33,33 at 6%)", async () => {
		const entryId = await seedAppointment(app, context, mine, {
			amountCents: 9999,
			partnerId: null,
		});
		for (const day of ["01", "02", "03"])
			await receive(entryId, 3333, `2027-03-${day}`);
		const march = await listReceipts(app.repos, context, { month: "2027-03" });
		// 33,33 × 6% = 1,9998 → 2,00 each; 99,99 × 6% would be 6,00 as well, but
		// the per-receipt profit is 31,33 × 3 = 93,99.
		expect(march.totals).toEqual({
			count: 3,
			receivedCents: 9999,
			taxCents: 600,
			commissionCents: 0,
			profitCents: 9399,
		});
		const summary = await getMonthlySummary(app.repos, context, { month: "2027-03" });
		expect(summary.taxCents).toBe(600);
	});

	it("totals the month per payment method, largest first", async () => {
		const entryId = await seedAppointment(app, context, mine);
		await receive(entryId, 5000);
		await receive(entryId, 7000);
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

describe("listOpenEntries", () => {
	it("leaves out entries paid exactly and overpaid ones", async () => {
		const exact = await seedAppointment(app, context, mine, { date: "2027-03-01" });
		await receive(exact, 40_000);
		const overpaid = await seedAppointment(app, context, mine, { date: "2027-03-02" });
		await receive(overpaid, 50_000);
		const partial = await seedAppointment(app, context, mine, { date: "2027-03-03" });
		await receive(partial, 15_000);
		const open = await seedAppointment(app, context, mine, { date: "2027-02-01" });

		const found = await listOpenEntries(app.repos, context);
		expect(found.entries.map((entry) => entry.id)).toEqual([open, partial]);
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

		const firstTwo = await listOpenEntries(app.repos, context, {
			query: "SEBASTIAO",
			limit: 2,
		});
		expect(firstTwo.entries.map((entry) => entry.date)).toEqual([
			"2027-03-01",
			"2027-03-02",
		]);
		expect(firstTwo.hasMore).toBe(true);
		expect(firstTwo.total).toEqual({ count: 3, openCents: 120_000 });
		const all = await listOpenEntries(app.repos, context, { query: "sebas", limit: 3 });
		expect(all.hasMore).toBe(false);
		const byPayer = await listOpenEntries(app.repos, context, { query: "prefeitura" });
		expect(byPayer).toEqual({
			entries: [],
			hasMore: false,
			total: { count: 0, openCents: 0 },
		});
	});
});

describe("listEntries and listPayerEntries", () => {
	it("ignores a partner the clinic does not have and says so", async () => {
		await seedAppointment(app, context, mine);
		const month = await listEntries(app.repos, context, {
			month: "2027-03",
			partnerId: "nao-existe",
		});
		expect(month.partnerId).toBeNull();
		expect(month.entries).toHaveLength(1);
		const known = await listEntries(app.repos, context, {
			month: "2027-03",
			partnerId: mine.otherPartnerId,
		});
		expect(known).toMatchObject({ partnerId: mine.otherPartnerId, entries: [] });
	});

	it("gives the latest entries of each payer and whether there are more", async () => {
		for (const day of ["01", "02", "03"]) {
			await createEntry(app.repos, context, {
				kind: "contract",
				date: `2027-03-${day}`,
				payerId: mine.payerId,
				amountCents: 100_000,
				hasInvoice: false,
			});
		}
		const [payer] = await listPayerEntries(app.repos, context, { perPayer: 2 });
		expect(payer?.entries.map((entry) => entry.date)).toEqual([
			"2027-03-03",
			"2027-03-02",
		]);
		expect(payer?.hasMore).toBe(true);
	});
});
