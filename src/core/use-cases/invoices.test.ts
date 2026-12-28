import { beforeEach, describe, expect, it } from "vitest";
import {
	appointmentOf,
	type RevenueFixture,
	seedAppointment,
	seedInvoice,
	seedRevenueFixture,
} from "../../test-support/revenue-fixtures.ts";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import {
	createAppointment,
	deleteAppointment,
	getAppointment,
	listAppointments,
	listAppointmentsOf,
	listOpenAppointments,
	updateAppointment,
} from "./appointments.ts";
import type { ClinicContext } from "./context.ts";
import {
	countPendingInvoices,
	createInvoice,
	deleteInvoice,
	listInvoices,
	listInvoicesOf,
	listPendingInvoices,
	updateInvoice,
} from "./invoices.ts";
import {
	createOtherRevenue,
	deleteOtherRevenue,
	listExpectedRevenue,
	receiveOtherRevenue,
	updateOtherRevenue,
} from "./other-revenues.ts";
import { registerReceipt } from "./receipts.ts";
import { getMonthlySummary } from "./summaries.ts";

const TODAY = "2027-03-15";
const ISSUED = { issueDate: TODAY, amountCents: 40_000 };

let app: TestApp;
let context: ClinicContext;
let mine: RevenueFixture;

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	mine = await seedRevenueFixture(app, context);
});

const ofAppointment = (appointmentId: string) =>
	listInvoicesOf(app.repos, context, { of: "appointment", appointmentId });
const ofRevenue = (revenueId: string) =>
	listInvoicesOf(app.repos, context, { of: "other", revenueId });
const pending = () => listPendingInvoices(app.repos, context);

/** 2.000,00 expected on 05/03/2027 with invoice, unless overridden. */
async function seedRevenue(overrides: Record<string, unknown> = {}): Promise<string> {
	const { id } = await createOtherRevenue(app.repos, context, {
		payerId: mine.payerId,
		description: "Horas de março",
		expectedDate: "2027-03-05",
		amountCents: 200_000,
		hasInvoice: true,
		...overrides,
	});
	return id;
}

describe("createInvoice", () => {
	it("freezes the clinic's rate and counts in the month it was issued", async () => {
		const appointmentId = await seedAppointment(app, context, mine, {
			date: "2027-02-10",
		});
		await createInvoice(app.repos, context, {
			source: { of: "appointment", appointmentId },
			...ISSUED,
			number: " 123 ",
		});
		const { invoices, totals } = await listInvoices(app.repos, context);
		expect(invoices).toMatchObject([
			{ who: "Paciente Teste", number: "123", taxRateBps: 600, issueDate: TODAY },
		]);
		expect(totals).toEqual({ count: 1, invoicedCents: 40_000, taxCents: 2400 });
		const february = await getMonthlySummary(app.repos, context, { month: "2027-02" });
		expect(february).toMatchObject({ billedCents: 40_000, invoicedCents: 0 });
	});

	it("is harmless when repeated with the same id", async () => {
		const appointmentId = await seedAppointment(app, context, mine);
		const id = crypto.randomUUID();
		await seedInvoice(app, context, appointmentId, { id });
		await seedInvoice(app, context, appointmentId, { id, amountCents: 1 });
		expect(await ofAppointment(appointmentId)).toMatchObject([
			{ id, amountCents: 40_000 },
		]);
	});

	it("refuses a second tap that saw what was already invoiced", async () => {
		const appointmentId = await seedAppointment(app, context, mine);
		const tap = () =>
			createInvoice(app.repos, context, {
				source: { of: "appointment", appointmentId },
				...ISSUED,
				seenMissingCents: 40_000,
			});
		await tap();
		await expect(tap()).rejects.toMatchObject({ code: "conflict" });
		expect(await ofAppointment(appointmentId)).toHaveLength(1);
	});

	it("refuses a day ahead, no amount, and what is marked without invoice", async () => {
		const appointmentId = await seedAppointment(app, context, mine);
		const source = { of: "appointment", appointmentId };
		const create = (fields: Record<string, unknown>) =>
			createInvoice(app.repos, context, { source, ...ISSUED, ...fields });
		await expect(create({ issueDate: "2027-03-16" })).rejects.toThrow("depois de hoje");
		await expect(create({ amountCents: 0 })).rejects.toThrow("maior que zero");
		const without = await seedAppointment(app, context, mine, { hasInvoice: false });
		await expect(
			create({ source: { of: "appointment", appointmentId: without } }),
		).rejects.toThrow("sem nota fiscal");
	});

	it("does not reach another clinic's records", async () => {
		const appointmentId = await seedAppointment(app, context, mine);
		const invoiceId = await seedInvoice(app, context, appointmentId);
		const other = await app.seedClinic("outra", "user-2");
		await expect(seedInvoice(app, other, appointmentId)).rejects.toMatchObject({
			code: "not_found",
		});
		await expect(
			deleteInvoice(app.repos, other, { id: invoiceId }),
		).rejects.toMatchObject({ code: "not_found" });
		expect(
			await listInvoicesOf(app.repos, other, { of: "appointment", appointmentId }),
		).toEqual([]);
		expect((await listPendingInvoices(app.repos, other)).items).toEqual([]);
		expect(await countPendingInvoices(app.repos, other)).toBe(0);
	});
});

describe("updateInvoice and deleteInvoice", () => {
	it("changes date and amount with the frozen rate, and refuses an old version", async () => {
		const appointmentId = await seedAppointment(app, context, mine);
		const id = await seedInvoice(app, context, appointmentId);
		const clinic = { ...context.clinic, taxRateBps: 900 };
		const edit = (version: number) =>
			updateInvoice(app.repos, { ...context, clinic }, { id, version, ...ISSUED });
		await edit(1);
		expect(await ofAppointment(appointmentId)).toMatchObject([
			{ issueDate: TODAY, taxRateBps: 600, version: 2 },
		]);
		await expect(edit(1)).rejects.toMatchObject({ code: "conflict" });
	});

	it("takes a rate typed for a month that had another one, and keeps it", async () => {
		const appointmentId = await seedAppointment(app, context, mine);
		const { id } = await createInvoice(app.repos, context, {
			source: { of: "appointment", appointmentId },
			...ISSUED,
			taxRateBps: 900,
		});
		const edit = (version: number, fields: Record<string, unknown>) =>
			updateInvoice(app.repos, context, { id, version, ...ISSUED, ...fields });
		await edit(1, { number: "7" });
		expect((await getMonthlySummary(app.repos, context)).taxCents).toBe(3600);
		await edit(2, { taxRateBps: 450 });
		expect((await getMonthlySummary(app.repos, context)).taxCents).toBe(1800);
		await expect(edit(3, { taxRateBps: 10_001 })).rejects.toThrow();
	});

	it("edits an old invoice dated ahead, as long as the date stays", async () => {
		const later = { ...context, today: "2027-04-20" };
		const appointmentId = await seedAppointment(app, context, mine);
		const { id } = await createInvoice(app.repos, later, {
			source: { of: "appointment", appointmentId },
			issueDate: "2027-04-10",
			amountCents: 40_000,
		});
		const edit = (version: number, issueDate: string) =>
			updateInvoice(app.repos, context, {
				id,
				version,
				issueDate,
				amountCents: 40_000,
				number: "7",
			});
		await edit(1, "2027-04-10");
		await expect(edit(2, "2027-04-11")).rejects.toThrow("depois de hoje");
	});

	it("gives back to what is still to be invoiced when deleted", async () => {
		const appointmentId = await seedAppointment(app, context, mine);
		const id = await seedInvoice(app, context, appointmentId);
		expect((await pending()).items).toEqual([]);
		await deleteInvoice(app.repos, context, { id });
		expect((await pending()).missingCents).toBe(40_000);
	});

	it("does not undo an invoice that was edited since", async () => {
		const appointmentId = await seedAppointment(app, context, mine);
		const id = await seedInvoice(app, context, appointmentId);
		await updateInvoice(app.repos, context, { id, version: 1, ...ISSUED });
		await expect(
			deleteInvoice(app.repos, context, { id, version: 1 }),
		).rejects.toMatchObject({ code: "conflict" });
		await deleteInvoice(app.repos, context, { id, version: 2 });
		expect(await ofAppointment(appointmentId)).toEqual([]);
	});
});

describe("listPendingInvoices", () => {
	it("lists what the invoices do not cover, the oldest first", async () => {
		const partly = await seedAppointment(app, context, mine);
		await seedInvoice(app, context, partly, { amountCents: 10_000 });
		await seedInvoice(app, context, partly, { amountCents: 5000 });
		const covered = await seedAppointment(app, context, mine);
		await seedInvoice(app, context, covered);
		await seedAppointment(app, context, mine, { hasInvoice: false });
		// Not attended yet: nothing to invoice until its day.
		await seedAppointment(app, context, mine, { date: "2027-03-16" });
		const revenue = await seedRevenue();

		const { items, missingCents } = await pending();

		expect(items).toMatchObject([
			{
				source: { of: "other", revenueId: revenue },
				who: "Prefeitura Exemplo",
				what: "Horas de março",
				date: "2027-03-05",
				missingCents: 200_000,
			},
			{ source: { of: "appointment", appointmentId: partly }, missingCents: 25_000 },
		]);
		expect(missingCents).toBe(225_000);
		// The menu's number is this list's, with the same rules.
		expect(await countPendingInvoices(app.repos, context)).toBe(2);
	});

	it("tells a date that is only expected from the day it happened", async () => {
		const late = await seedRevenue();
		const ahead = await seedRevenue({ expectedDate: "2027-04-28" });
		const arrived = await seedRevenue({
			date: "2027-03-10",
			expectedDate: "2027-02-20",
		});
		const visit = await seedAppointment(app, context, mine, { date: TODAY });
		// Marked before its day: it only comes in when it happens, never as expected.
		await seedAppointment(app, context, mine, { date: "2027-04-01" });

		const { items } = await pending();

		expect(
			items.map(({ source, date, isExpected }) => [
				source.of === "other" ? source.revenueId : source.appointmentId,
				date,
				isExpected,
			]),
		).toEqual([
			[late, "2027-03-05", true],
			[arrived, "2027-03-10", false],
			[visit, TODAY, false],
			[ahead, "2027-04-28", true],
		]);
	});
});

describe("where the invoice of an appointment stands, in every list", () => {
	it("adds up its own invoices only, whatever the receipts", async () => {
		const date = "2027-03-10";
		const none = await seedAppointment(app, context, mine, { date, hasInvoice: false });
		const nothing = await seedAppointment(app, context, mine, { date });
		const part = await seedAppointment(app, context, mine, { date });
		const whole = await seedAppointment(app, context, mine, { date });
		await seedInvoice(app, context, part, { amountCents: 10_000 });
		// Two invoices and two receipts: joined to each other they would count twice.
		await seedInvoice(app, context, whole, { amountCents: 15_000 });
		await seedInvoice(app, context, whole, { amountCents: 25_000 });
		for (const amountCents of [5000, 6000]) {
			await registerReceipt(app.repos, context, {
				appointmentId: whole,
				date,
				amountCents,
			});
		}
		// Other revenue's invoice is nobody's here.
		const revenueId = await seedRevenue();
		await createInvoice(app.repos, context, {
			source: { of: "other", revenueId },
			...ISSUED,
		});

		const expected = new Map([
			[none, ["none", 0]],
			[nothing, ["pending", 0]],
			[part, ["pending", 10_000]],
			[whole, ["issued", 40_000]],
		]);
		const month = await listAppointments(app.repos, context, { month: "2027-03" });
		const open = await listOpenAppointments(app.repos, context);
		const own = await listAppointmentsOf(app.repos, context, {
			patientId: mine.patientId,
		});
		for (const list of [month.appointments, open.appointments, own]) {
			const seen = list.map((each) => [
				each.id,
				[each.invoiceState, each.invoicedCents],
			]);
			expect(new Map(seen as [string, [string, number]][])).toEqual(expected);
		}
		const { appointment } = await getAppointment(app.repos, context, { id: whole });
		expect(appointment).toMatchObject({
			invoiceState: "issued",
			invoicedCents: 40_000,
			receivedCents: 11_000,
		});
	});
});

describe("an appointment with its invoice", () => {
	it("saves both together, or neither", async () => {
		const { id } = await createAppointment(app.repos, context, {
			...appointmentOf(mine),
			invoice: ISSUED,
		});
		const detail = await getAppointment(app.repos, context, { id });
		expect(detail.invoices).toMatchObject([ISSUED]);
		expect(detail.missingInvoiceCents).toBe(0);

		const refused = { ...appointmentOf(mine), hasInvoice: false, invoice: ISSUED };
		await expect(createAppointment(app.repos, context, refused)).rejects.toThrow(
			"Marque",
		);
		const march = await getMonthlySummary(app.repos, context, { month: "2027-03" });
		expect(march).toMatchObject({ appointmentCount: 1, invoicedCents: 40_000 });
	});

	it("keeps the invoice when the value changes, and says what is missing", async () => {
		const appointmentId = await seedAppointment(app, context, mine);
		await seedInvoice(app, context, appointmentId);
		await updateAppointment(app.repos, context, {
			id: appointmentId,
			version: 1,
			...appointmentOf(mine, { amountCents: 50_000 }),
		});
		const detail = await getAppointment(app.repos, context, { id: appointmentId });
		expect(detail.invoices).toMatchObject([{ amountCents: 40_000 }]);
		expect(detail.missingInvoiceCents).toBe(10_000);
	});

	it("cannot lose the mark or be deleted while it has one", async () => {
		const appointmentId = await seedAppointment(app, context, mine);
		await seedInvoice(app, context, appointmentId);
		await expect(
			updateAppointment(app.repos, context, {
				id: appointmentId,
				version: 1,
				...appointmentOf(mine, { hasInvoice: false }),
			}),
		).rejects.toThrow("Exclua a nota antes");
		await expect(
			deleteAppointment(app.repos, context, { id: appointmentId }),
		).rejects.toThrow("tem nota fiscal");
	});
});

describe("other revenue with its invoice", () => {
	it("registers it while still expected, without counting as received", async () => {
		const id = await seedRevenue({ invoice: { ...ISSUED, amountCents: 200_000 } });
		expect(await ofRevenue(id)).toMatchObject([
			{ who: "Prefeitura Exemplo", what: "Horas de março", amountCents: 200_000 },
		]);
		const march = await getMonthlySummary(app.repos, context, { month: "2027-03" });
		expect(march).toMatchObject({
			invoicedCents: 200_000,
			taxCents: 12_000,
			receivedCents: 0,
		});
	});

	it.each([
		["has none to issue for the rest when the invoice covered it", 200_000, false],
		["keeps the rest to be invoiced when nothing was", null, true],
	])("partly received, %s", async (_, amountCents, hasInvoice) => {
		const invoice = amountCents ? { ...ISSUED, amountCents } : null;
		const id = await seedRevenue({ invoice });
		await receiveOtherRevenue(app.repos, context, {
			id,
			version: 1,
			date: TODAY,
			amountCents: 150_000,
			keepRest: true,
			restId: crypto.randomUUID(),
		});
		const { items } = await listExpectedRevenue(app.repos, context);
		expect(items).toMatchObject([{ amountCents: 50_000, hasInvoice }]);
	});

	it("cannot lose the mark or be deleted while it has one", async () => {
		const id = await seedRevenue({ invoice: ISSUED });
		const stored = await app.repos.otherRevenues.findById(context.clinic.id, id);
		await expect(
			updateOtherRevenue(app.repos, context, {
				...stored,
				terms: null,
				hasInvoice: false,
			}),
		).rejects.toThrow("Exclua a nota antes");
		await expect(
			deleteOtherRevenue(app.repos, context, { id, version: 1 }),
		).rejects.toThrow("tem nota fiscal");
	});

	it("says how much of the rest the invoices already cover", async () => {
		const receive = async (invoicedCents: number) => {
			const id = await seedRevenue({
				invoice: { issueDate: TODAY, amountCents: invoicedCents },
			});
			return receiveOtherRevenue(app.repos, context, {
				id,
				version: 1,
				date: TODAY,
				amountCents: 150_000,
				keepRest: true,
			});
		};
		expect(await receive(100_000)).toEqual({ restInvoicedCents: 0 });
		expect(await receive(180_000)).toEqual({ restInvoicedCents: 30_000 });
		expect(await receive(200_000)).toEqual({ restInvoicedCents: 0 });
	});

	it("is not deleted by a screen that has not seen the money arrive", async () => {
		const id = await seedRevenue();
		await receiveOtherRevenue(app.repos, context, {
			id,
			version: 1,
			date: TODAY,
			amountCents: 200_000,
		});
		await expect(
			deleteOtherRevenue(app.repos, context, { id, version: 1 }),
		).rejects.toMatchObject({ code: "conflict" });
	});
});
