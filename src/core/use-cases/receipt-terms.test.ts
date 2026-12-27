import { beforeEach, describe, expect, it } from "vitest";
import {
	appointmentOf,
	type RevenueFixture,
	seedAppointment,
	seedRevenueFixture,
} from "../../test-support/revenue-fixtures.ts";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import {
	type CreateAppointmentInput,
	getAppointment,
	updateAppointment,
} from "./appointments.ts";
import type { ClinicContext } from "./context.ts";
import { listReceipts, registerReceipt, updateReceipt } from "./receipts.ts";
import { getMonthlySummary } from "./summaries.ts";

let app: TestApp;
let context: ClinicContext;
let mine: RevenueFixture;
let appointmentId: string;

/** Edits the 400,00 appointment as its form would, with the changes. */
async function editAppointment(
	changes: Partial<CreateAppointmentInput>,
): Promise<void> {
	const { appointment } = await getAppointment(app.repos, context, {
		id: appointmentId,
	});
	await updateAppointment(app.repos, context, {
		id: appointmentId,
		version: appointment.version,
		...appointmentOf(mine),
		...changes,
	});
}

async function receive(date: string, amountCents: number): Promise<string> {
	const { id } = await registerReceipt(app.repos, context, {
		appointmentId,
		date,
		amountCents,
	});
	return id;
}

/**
 * What March realized: the cash-basis figures of the summary and each receipt's
 * terms and commission. (The appointment's open balance is not here: it rightly moves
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
			profitBeforeExpensesCents: march.profitBeforeExpensesCents,
			netProfitCents: march.netProfitCents,
		},
		totals,
		receipts: receipts.map(
			({ id, date, amountCents, terms, partnerName, commissionCents }) => ({
				id,
				date,
				amountCents,
				terms,
				partnerName,
				commissionCents,
			}),
		),
	};
}

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	mine = await seedRevenueFixture(app, context);
	appointmentId = await seedAppointment(app, context, mine);
	// March: 100,00 received with Parceira A (40%).
	await receive("2027-03-10", 10_000);
});

describe("receipts keep the terms of when they were registered", () => {
	it("freezes the appointment's commission and partner on the receipt", async () => {
		const { receipts } = await marchSnapshot();
		expect(receipts).toMatchObject([
			{
				terms: {
					partnerId: mine.partnerId,
					commissionRateBps: 4000,
				},
				partnerName: "Parceira A",
				commissionCents: 4000,
			},
		]);
	});

	it("does not rewrite the earlier receipt or its month when the partner changes", async () => {
		const before = await marchSnapshot();
		await editAppointment({ partnerId: mine.otherPartnerId });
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

	it("does not rewrite it when the commission of the appointment changes", async () => {
		const before = await marchSnapshot();
		await editAppointment({ commissionRateBps: 1000 });
		const laterId = await receive("2027-04-05", 10_000);

		expect(await marchSnapshot()).toEqual(before);
		const { receipts } = await getAppointment(app.repos, context, {
			id: appointmentId,
		});
		const later = receipts.find((receipt) => receipt.id === laterId);
		expect(later?.commissionCents).toBe(1000);
	});

	it("uses the new terms in the forecast of the appointment", async () => {
		await editAppointment({ hasInvoice: false, partnerId: null });
		const { forecast } = await getAppointment(app.repos, context, {
			id: appointmentId,
		});
		expect(forecast).toMatchObject({ taxCents: 0, commissionCents: 0 });
	});

	it("keeps the terms when the receipt itself is edited", async () => {
		await editAppointment({ partnerId: mine.otherPartnerId, hasInvoice: false });
		const { receipts } = await getAppointment(app.repos, context, {
			id: appointmentId,
		});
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
				terms: { partnerId: mine.partnerId, commissionRateBps: 4000 },
				commissionCents: 8000,
			},
		]);
	});

	it("leaves material whole in the month of the appointment, with its current partner", async () => {
		await editAppointment({ materialCents: 5000, partnerId: mine.otherPartnerId });
		const march = await getMonthlySummary(app.repos, context, { month: "2027-03" });
		expect(march.materialCents).toBe(5000);
		expect(march.partners).toEqual([
			{
				partnerId: mine.partnerId,
				commissionCents: 4000,
				materialCents: 0,
				transferCents: 4000,
			},
			{
				partnerId: mine.otherPartnerId,
				commissionCents: 0,
				materialCents: 5000,
				transferCents: 5000,
			},
		]);
	});
});
