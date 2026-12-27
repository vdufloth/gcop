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
import { createPaymentMethod } from "./payment-methods.ts";
import { registerReceipt } from "./receipts.ts";
import { getYearlySummary } from "./summaries.ts";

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
		const [resumo] = (await getYearlySummary(app.repos, context, { year: 2027 })).slice(
			MARCH,
		);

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

		expect(
			(await getCashFlow(app.repos, context, { year: 2028 })).extendUntil,
		).toBeNull();
		expect((await getCashFlow(app.repos, context, { year: 2029 })).extendUntil).toBe(
			"2029-12",
		);
		expect(
			(await getCashFlow(app.repos, context, { year: 2033 })).extendUntil,
		).toBeNull();
	});
});
