import { beforeEach, describe, expect, it } from "vitest";
import {
	appointmentOf,
	type RevenueFixture,
	seedAppointment,
	seedRevenueFixture,
} from "../../test-support/revenue-fixtures.ts";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import type { ClinicContext } from "./context.ts";
import { type CreateEntryInput, getEntry, updateEntry } from "./entries.ts";
import { listReceipts, registerReceipt, updateReceipt } from "./receipts.ts";
import { getMonthlySummary } from "./summaries.ts";

let app: TestApp;
let context: ClinicContext;
let mine: RevenueFixture;
let entryId: string;

/** Edits the 400,00 entry as its form would, with the changes. */
async function editEntry(changes: Partial<CreateEntryInput>): Promise<void> {
	const { entry } = await getEntry(app.repos, context, { id: entryId });
	await updateEntry(app.repos, context, {
		id: entryId,
		version: entry.version,
		...appointmentOf(mine),
		...changes,
	});
}

async function receive(date: string, amountCents: number): Promise<string> {
	const { id } = await registerReceipt(app.repos, context, {
		entryId,
		date,
		amountCents,
	});
	return id;
}

/**
 * What March realized: the cash-basis figures of the summary and each receipt's
 * terms and breakdown. (The entry's open balance is not here: it rightly moves
 * when a later receipt comes in.)
 */
async function marchSnapshot() {
	const march = await getMonthlySummary(app.repos, context, { month: "2027-03" });
	const { receipts, totals } = await listReceipts(app.repos, context, {
		month: "2027-03",
	});
	return {
		march: {
			receivedCents: march.receivedCents,
			taxCents: march.taxCents,
			partners: march.partners,
			transferTotalCents: march.transferTotalCents,
			profitBeforeFixedCostsCents: march.profitBeforeFixedCostsCents,
			netProfitCents: march.netProfitCents,
		},
		totals,
		receipts: receipts.map(
			({ id, date, amountCents, terms, partnerName, breakdown }) => ({
				id,
				date,
				amountCents,
				terms,
				partnerName,
				breakdown,
			}),
		),
	};
}

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	mine = await seedRevenueFixture(app, context);
	entryId = await seedAppointment(app, context, mine);
	// March: 100,00 received with invoice (6%) and Parceira A (40%).
	await receive("2027-03-10", 10_000);
});

describe("receipts keep the terms of when they were registered", () => {
	it("freezes the entry's invoice, rates and partner on the receipt", async () => {
		const { receipts } = await marchSnapshot();
		expect(receipts).toMatchObject([
			{
				terms: {
					partnerId: mine.partnerId,
					hasInvoice: true,
					taxRateBps: 600,
					commissionRateBps: 4000,
				},
				partnerName: "Parceira A",
				breakdown: { taxCents: 600, commissionCents: 4000, profitCents: 5400 },
			},
		]);
	});

	it("does not rewrite the earlier receipt or its month when the partner changes", async () => {
		const before = await marchSnapshot();
		await editEntry({ partnerId: mine.otherPartnerId });
		await receive("2027-04-05", 10_000);

		expect(await marchSnapshot()).toEqual(before);
		expect(before.march.partners).toEqual([
			{
				partnerId: mine.partnerId,
				commissionCents: 4000,
				materialCents: 0,
				transferCents: 4000,
			},
		]);
		const april = await getMonthlySummary(app.repos, context, { month: "2027-04" });
		expect(april.partners).toEqual([
			{
				partnerId: mine.otherPartnerId,
				commissionCents: 2500,
				materialCents: 0,
				transferCents: 2500,
			},
		]);
	});

	it("does not rewrite it when the commission of the entry changes", async () => {
		const before = await marchSnapshot();
		await editEntry({ commissionRateBps: 1000 });
		const laterId = await receive("2027-04-05", 10_000);

		expect(await marchSnapshot()).toEqual(before);
		const { receipts } = await getEntry(app.repos, context, { id: entryId });
		const later = receipts.find((receipt) => receipt.id === laterId);
		expect(later?.breakdown).toEqual({
			taxCents: 600,
			commissionCents: 1000,
			profitCents: 8400,
		});
	});

	it("does not rewrite it when the invoice is turned off", async () => {
		const before = await marchSnapshot();
		await editEntry({ hasInvoice: false });
		await receive("2027-04-05", 10_000);

		expect(await marchSnapshot()).toEqual(before);
		expect(before.march.taxCents).toBe(600);
		const april = await getMonthlySummary(app.repos, context, { month: "2027-04" });
		expect(april.taxCents).toBe(0);
	});

	it("uses the new terms in the forecast of the entry", async () => {
		await editEntry({ hasInvoice: false, partnerId: null });
		const { forecast } = await getEntry(app.repos, context, { id: entryId });
		expect(forecast).toMatchObject({ taxCents: 0, commissionCents: 0 });
	});

	it("keeps the terms when the receipt itself is edited", async () => {
		await editEntry({ partnerId: mine.otherPartnerId, hasInvoice: false });
		const { receipts } = await getEntry(app.repos, context, { id: entryId });
		const [receipt] = receipts;
		if (!receipt) throw new Error("The seeded receipt is missing");
		await updateReceipt(app.repos, context, {
			id: receipt.id,
			version: receipt.version,
			date: "2027-03-12",
			amountCents: 20_000,
		});
		const after = await marchSnapshot();
		expect(after.receipts).toMatchObject([
			{
				date: "2027-03-12",
				terms: { partnerId: mine.partnerId, hasInvoice: true, commissionRateBps: 4000 },
				breakdown: { taxCents: 1200, commissionCents: 8000, profitCents: 10_800 },
			},
		]);
	});

	it("leaves material whole in the month of the entry, with its current partner", async () => {
		await editEntry({ materialCents: 5000, partnerId: mine.otherPartnerId });
		const march = await getMonthlySummary(app.repos, context, { month: "2027-03" });
		expect(march.materialCents).toBe(5000);
		expect(march.partners).toEqual([
			{
				partnerId: mine.otherPartnerId,
				commissionCents: 0,
				materialCents: 5000,
				transferCents: 5000,
			},
			{
				partnerId: mine.partnerId,
				commissionCents: 4000,
				materialCents: 0,
				transferCents: 4000,
			},
		]);
	});
});
