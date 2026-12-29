import { beforeEach, describe, expect, it } from "vitest";
import {
	seedExpense,
	seedRecurringExpense,
} from "../../test-support/expense-fixtures.ts";
import {
	type RevenueFixture,
	seedAppointment,
	seedInvoice,
	seedRevenueFixture,
} from "../../test-support/revenue-fixtures.ts";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import { getCashFlow } from "./cash-flow.ts";
import type { ClinicContext } from "./context.ts";
import { getHomeOverview } from "./home.ts";
import { createOtherRevenue } from "./other-revenues.ts";
import { createPaymentMethod } from "./payment-methods.ts";
import { registerReceipt } from "./receipts.ts";
import { getYearlyStatement } from "./summaries.ts";

let app: TestApp;
let context: ClinicContext;
let mine: RevenueFixture;

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	mine = await seedRevenueFixture(app, context);
});

const MARCH = 2;

describe("getCashFlow", () => {
	it("takes receipts in, transfers and expenses out, as the Resumo counts them", async () => {
		const pix = await createPaymentMethod(app.repos, context, { name: "Pix" });
		const appointmentId = await seedAppointment(app, context, mine, {
			materialCents: 2000,
		});
		await registerReceipt(app.repos, context, {
			appointmentId,
			date: "2027-03-10",
			amountCents: 40_000,
			paymentMethodId: pix.id,
		});
		await seedExpense(app, context, {
			description: "Conserto",
			amountCents: 5000,
			dueDate: "2027-02-20",
			paidDate: "2027-03-02",
		});
		await seedExpense(app, context, {
			description: "Guia",
			category: "Impostos sobre a receita",
			amountCents: 2400,
			dueDate: "2027-03-20",
			paidDate: "2027-03-15",
		});

		const flow = await getCashFlow(app.repos, context, { year: 2027 });
		const { months } = await getYearlyStatement(app.repos, context, { year: 2027 });
		const resumo = months[MARCH];

		expect(flow.inflows.cells[MARCH]).toBe(40_000);
		expect(flow.byMethod).toEqual([
			expect.objectContaining({ id: pix.id, label: "Pix", totalCents: 40_000 }),
		]);
		expect(flow.transfers.cells[MARCH]).toBe(
			(resumo?.commissionCents ?? 0) + (resumo?.materialCents ?? 0),
		);
		expect(
			flow.groups.map((group) => [group.label, group.kind, group.cells[MARCH]]),
		).toEqual([
			["Administrativo", "result", 5000],
			["Impostos", "cash_only", 2400],
		]);
		expect(flow.outflows.cells[MARCH]).toBe(flow.transfers.cells[MARCH] + 5000 + 2400);
		expect(flow.balance.cells[MARCH]).toBe(40_000 - (flow.outflows.cells[MARCH] ?? 0));
	});

	it("shows the tax of the invoices in the month after, January reading December", async () => {
		const appointmentId = await seedAppointment(app, context, mine);
		await seedInvoice(app, context, appointmentId, { issueDate: "2026-12-31" });
		await seedInvoice(app, context, appointmentId, {
			issueDate: "2027-03-01",
			amountCents: 10_000,
		});
		await seedInvoice(app, context, appointmentId, { issueDate: "2027-12-01" });

		const { taxReference } = await getCashFlow(app.repos, context, { year: 2027 });

		const cells = [2400, 0, 0, 600, 0, 0, 0, 0, 0, 0, 0, 0];
		expect(taxReference).toMatchObject({ cells, totalCents: 3000 });
	});

	it("counts the unpaid as still to pay up to now and as forecast after", async () => {
		await seedRecurringExpense(app, context, {
			amountCents: 100_000,
			startMonth: "2027-02",
		});

		const flow = await getCashFlow(app.repos, context);

		expect(flow.forecast.slice(0, 4)).toEqual([false, false, false, true]);
		expect(flow.unpaid.cells.slice(0, 4)).toEqual([0, 100_000, 100_000, 0]);
		expect(flow.groups[0]?.cells.slice(0, 5)).toEqual([0, 0, 0, 100_000, 100_000]);
		expect(flow.cumulative[4]).toBe(-200_000);
	});

	it("offers to generate the recurring expenses of a year past their horizon", async () => {
		await seedRecurringExpense(app, context, {
			amountCents: 100,
			startMonth: "2027-01",
		});
		const missingIn = async (year: number) =>
			(await getCashFlow(app.repos, context, { year })).missingRecurring;

		expect(await missingIn(2028)).toBeNull();
		expect(await missingIn(2029)).toEqual({ extendTo: "2029-12", limit: null });
		expect(await missingIn(2033)).toEqual({ extendTo: null, limit: "2032-02" });
	});

	it("shows open charges apart: past ones now, future ones in their month", async () => {
		const january = await seedAppointment(app, context, mine, { date: "2027-01-20" });
		await seedAppointment(app, context, mine, { date: "2027-05-04" });
		const before = await getCashFlow(app.repos, context, { year: 2027 });
		expect(before.receivable.cells).toEqual([
			0, 0, 40_000, 0, 40_000, 0, 0, 0, 0, 0, 0, 0,
		]);

		await registerReceipt(app.repos, context, {
			appointmentId: january,
			date: "2027-02-10",
			amountCents: 15_000,
		});
		const paidMore = await seedAppointment(app, context, mine, { date: "2027-03-01" });
		await registerReceipt(app.repos, context, {
			appointmentId: paidMore,
			date: "2027-03-01",
			amountCents: 45_000,
		});
		for (const [expectedDate, amountCents] of [
			["2027-03-03", 1000],
			["2027-04-10", 2000],
			["2028-01-10", 4000],
		] as const) {
			await createOtherRevenue(app.repos, context, {
				payerId: mine.payerId,
				expectedDate,
				amountCents,
				hasInvoice: false,
			});
		}
		const flow = await getCashFlow(app.repos, context, { year: 2027 });
		// An overpaid appointment takes nothing from what the others owe.
		expect(flow.receivable.cells).toEqual([
			0, 0, 26_000, 2000, 40_000, 0, 0, 0, 0, 0, 0, 0,
		]);
		const next = await getCashFlow(app.repos, context, { year: 2028 });
		expect(next.receivable.cells[0]).toBe(4000);
		const past = await getCashFlow(app.repos, context, { year: 2026 });
		expect(past.receivable.totalCents).toBe(0);

		// The same total as "Cobranças em aberto".
		const { charges } = await getHomeOverview(app.repos, context);
		expect(flow.receivable.totalCents + next.receivable.totalCents).toBe(
			charges.totalCents,
		);
	});

	it("leaves every other figure as it was with charges open", async () => {
		await seedRecurringExpense(app, context, {
			amountCents: 100_000,
			startMonth: "2027-02",
		});
		const { receivable: none, ...before } = await getCashFlow(app.repos, context);
		await seedAppointment(app, context, mine, { date: "2027-02-01" });
		await seedAppointment(app, context, mine, { date: "2027-06-01" });
		const { receivable, ...after } = await getCashFlow(app.repos, context);

		expect(none.totalCents).toBe(0);
		expect(receivable.totalCents).toBe(80_000);
		expect(after).toEqual(before);
	});

	it("does not read the charges of another clinic", async () => {
		await seedAppointment(app, context, mine);
		const other = await app.seedClinic("outra", "user-2");
		expect((await getCashFlow(app.repos, other)).receivable.totalCents).toBe(0);
	});
});
