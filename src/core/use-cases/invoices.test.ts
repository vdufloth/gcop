import { beforeEach, describe, expect, it } from "vitest";
import {
	appointmentOf,
	type RevenueFixture,
	seedAppointment,
	seedInvoice,
	seedRevenueFixture,
} from "../../test-support/revenue-fixtures.ts";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import type { ClinicContext } from "./context.ts";
import { createEntry, deleteEntry, getEntry, updateEntry } from "./entries.ts";
import {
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

const ofEntry = (entryId: string) =>
	listInvoicesOf(app.repos, context, { of: "entry", entryId });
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
		const entryId = await seedAppointment(app, context, mine, { date: "2027-02-10" });
		await createInvoice(app.repos, context, {
			source: { of: "entry", entryId },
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
		const entryId = await seedAppointment(app, context, mine);
		const id = crypto.randomUUID();
		await seedInvoice(app, context, entryId, { id });
		await seedInvoice(app, context, entryId, { id, amountCents: 1 });
		expect(await ofEntry(entryId)).toMatchObject([{ id, amountCents: 40_000 }]);
	});

	it("refuses a day ahead, no amount, and what is marked without invoice", async () => {
		const entryId = await seedAppointment(app, context, mine);
		const source = { of: "entry", entryId };
		const create = (fields: Record<string, unknown>) =>
			createInvoice(app.repos, context, { source, ...ISSUED, ...fields });
		await expect(create({ issueDate: "2027-03-16" })).rejects.toThrow("depois de hoje");
		await expect(create({ amountCents: 0 })).rejects.toThrow("maior que zero");
		const without = await seedAppointment(app, context, mine, { hasInvoice: false });
		await expect(create({ source: { of: "entry", entryId: without } })).rejects.toThrow(
			"sem nota fiscal",
		);
	});

	it("does not reach another clinic's records", async () => {
		const entryId = await seedAppointment(app, context, mine);
		const invoiceId = await seedInvoice(app, context, entryId);
		const other = await app.seedClinic("outra", "user-2");
		await expect(seedInvoice(app, other, entryId)).rejects.toMatchObject({
			code: "not_found",
		});
		await expect(
			deleteInvoice(app.repos, other, { id: invoiceId }),
		).rejects.toMatchObject({ code: "not_found" });
		expect(await listInvoicesOf(app.repos, other, { of: "entry", entryId })).toEqual(
			[],
		);
		expect((await listPendingInvoices(app.repos, other)).items).toEqual([]);
	});
});

describe("updateInvoice and deleteInvoice", () => {
	it("changes date and amount with the frozen rate, and refuses an old version", async () => {
		const entryId = await seedAppointment(app, context, mine);
		const id = await seedInvoice(app, context, entryId);
		const clinic = { ...context.clinic, taxRateBps: 900 };
		const edit = (version: number) =>
			updateInvoice(app.repos, { ...context, clinic }, { id, version, ...ISSUED });
		await edit(1);
		expect(await ofEntry(entryId)).toMatchObject([
			{ issueDate: TODAY, taxRateBps: 600, version: 2 },
		]);
		await expect(edit(1)).rejects.toMatchObject({ code: "conflict" });
	});

	it("gives back to what is still to be invoiced when deleted", async () => {
		const entryId = await seedAppointment(app, context, mine);
		const id = await seedInvoice(app, context, entryId);
		expect((await pending()).items).toEqual([]);
		await deleteInvoice(app.repos, context, { id });
		expect((await pending()).missingCents).toBe(40_000);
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
			{ source: { of: "entry", entryId: partly }, missingCents: 25_000 },
		]);
		expect(missingCents).toBe(225_000);
	});
});

describe("an appointment with its invoice", () => {
	it("saves both together, or neither", async () => {
		const { id } = await createEntry(app.repos, context, {
			...appointmentOf(mine),
			invoice: ISSUED,
		});
		const detail = await getEntry(app.repos, context, { id });
		expect(detail.invoices).toMatchObject([ISSUED]);
		expect(detail.missingInvoiceCents).toBe(0);

		const refused = { ...appointmentOf(mine), hasInvoice: false, invoice: ISSUED };
		await expect(createEntry(app.repos, context, refused)).rejects.toThrow("Marque");
		const march = await getMonthlySummary(app.repos, context, { month: "2027-03" });
		expect(march).toMatchObject({ entryCount: 1, invoicedCents: 40_000 });
	});

	it("keeps the invoice when the value changes, and says what is missing", async () => {
		const entryId = await seedAppointment(app, context, mine);
		await seedInvoice(app, context, entryId);
		await updateEntry(app.repos, context, {
			id: entryId,
			version: 1,
			...appointmentOf(mine, { amountCents: 50_000 }),
		});
		const detail = await getEntry(app.repos, context, { id: entryId });
		expect(detail.invoices).toMatchObject([{ amountCents: 40_000 }]);
		expect(detail.missingInvoiceCents).toBe(10_000);
	});

	it("cannot lose the mark or be deleted while it has one", async () => {
		const entryId = await seedAppointment(app, context, mine);
		await seedInvoice(app, context, entryId);
		await expect(
			updateEntry(app.repos, context, {
				id: entryId,
				version: 1,
				...appointmentOf(mine, { hasInvoice: false }),
			}),
		).rejects.toThrow("Exclua a nota antes");
		await expect(deleteEntry(app.repos, context, { id: entryId })).rejects.toThrow(
			"tem nota fiscal",
		);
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
