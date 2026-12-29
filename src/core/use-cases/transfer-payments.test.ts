import { beforeEach, describe, expect, it } from "vitest";
import {
	type RevenueFixture,
	seedAppointment,
	seedRevenueFixture,
} from "../../test-support/revenue-fixtures.ts";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import { newId } from "../domain/id.ts";
import { getCashFlow } from "./cash-flow.ts";
import { updateClinicSettings } from "./clinic-settings.ts";
import { type ClinicContext, resolveClinicContext } from "./context.ts";
import { getPartnerReport, listPartnerTransfers } from "./partner-reports.ts";
import { setPartnerActive } from "./partners.ts";
import { deleteReceipt, registerReceipt } from "./receipts.ts";
import { getMonthStatement, getYearlyStatement } from "./summaries.ts";
import {
	registerTransferPayment,
	undoTransferPayment,
	updateTransferPayment,
} from "./transfer-payments.ts";

const FEBRUARY = "2027-02";
const JAN = 0;
const FEB = 1;
const MAR = 2;

let app: TestApp;
let context: ClinicContext;
let other: ClinicContext;
let mine: RevenueFixture;

/** 40% of `amountCents` to "Parceira A", received on `date`. */
async function receive(date: string, amountCents: number): Promise<string> {
	const appointmentId = await seedAppointment(app, context, mine, { date });
	const receipt = { appointmentId, date, amountCents };
	return (await registerReceipt(app.repos, context, receipt)).id;
}

function register(overrides: Record<string, unknown> = {}) {
	return registerTransferPayment(app.repos, context, {
		partnerId: mine.partnerId,
		month: FEBRUARY,
		paidDate: "2027-03-10",
		amountCents: 4000,
		...overrides,
	});
}

async function february() {
	const input = { month: FEBRUARY, partnerId: mine.partnerId };
	return getPartnerReport(app.repos, context, input);
}

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	other = await app.seedClinic("outra", "user-2");
	mine = await seedRevenueFixture(app, context);
	await receive("2027-02-10", 10_000);
});

describe("registerTransferPayment", () => {
	it("settles the transfer, on the report and on the overview", async () => {
		expect((await february()).settlement).toMatchObject({
			status: "overdue",
			daysLate: 5,
		});
		const { id } = await register();

		const report = await february();
		expect(report.settlement.status).toBe("paid");
		expect(report.payment).toEqual({
			id,
			version: 1,
			paidDate: "2027-03-10",
			amountCents: 4000,
		});
		const { rows, missingCents, dueDate } = await listPartnerTransfers(
			app.repos,
			context,
			{ month: FEBRUARY },
		);
		expect(rows.map((row) => row.paid?.settlement.status)).toEqual(["paid", "none"]);
		expect({ missingCents, dueDate }).toEqual({
			missingCents: 0,
			dueDate: "2027-03-10",
		});
	});

	it("is written once when the same save arrives twice", async () => {
		const id = newId();
		await register({ id });
		await register({ id, amountCents: 1 });
		expect((await february()).payment).toMatchObject({ id, amountCents: 4000 });
	});

	it("refuses a second payment of the same partner and month", async () => {
		await register();
		await expect(register()).rejects.toMatchObject({ code: "conflict" });
		// The database refuses it too, whatever the use case saw.
		const again = app.repos.transferPayments.insert(context.clinic.id, {
			id: newId(),
			partnerId: mine.partnerId,
			month: FEBRUARY,
			paidDate: "2027-03-10",
			amountCents: 1,
		});
		await expect(again).rejects.toMatchObject({ code: "invalid" });
	});

	it("refuses a month with nothing to pay, a future date and bad amounts", async () => {
		await expect(register({ month: "2027-01" })).rejects.toThrow("Não há repasse");
		await expect(register({ partnerId: mine.otherPartnerId })).rejects.toThrow(
			"Não há repasse",
		);
		await expect(register({ paidDate: "2027-03-16" })).rejects.toMatchObject({
			field: "paidDate",
		});
		for (const amountCents of [0, -1, 10.5, null]) {
			await expect(register({ amountCents })).rejects.toThrow();
		}
		for (const month of ["2027-13", "1999-12", undefined]) {
			await expect(register({ month })).rejects.toThrow();
		}
		expect((await february()).payment).toBeNull();
	});

	it("never crosses clinics", async () => {
		const { id } = await register();
		const stolen = registerTransferPayment(app.repos, other, {
			partnerId: mine.partnerId,
			month: FEBRUARY,
			paidDate: "2027-03-10",
			amountCents: 1,
		});
		await expect(stolen).rejects.toThrow("Parceiro não encontrado.");
		const change = { id, version: 1, paidDate: "2027-03-01", amountCents: 1 };
		await expect(updateTransferPayment(app.repos, other, change)).rejects.toMatchObject(
			{ code: "not_found" },
		);
		await expect(
			undoTransferPayment(app.repos, other, { id, version: 1 }),
		).rejects.toMatchObject({ code: "not_found" });
		expect((await february()).payment).toMatchObject({ version: 1, amountCents: 4000 });
		// Nor could a payment of this clinic point to the partner of another.
		const theirs = app.repos.transferPayments.insert(other.clinic.id, {
			id: newId(),
			partnerId: mine.partnerId,
			month: FEBRUARY,
			paidDate: "2027-03-10",
			amountCents: 1,
		});
		await expect(theirs).rejects.toThrow(/FOREIGN KEY/);
	});
});

describe("a month that changes after its payment", () => {
	it("tells the difference, which goes into the same payment", async () => {
		const { id } = await register();
		await receive("2027-02-20", 5000);
		expect((await february()).settlement).toMatchObject({
			status: "underpaid",
			missingCents: 2000,
		});
		const overview = await listPartnerTransfers(app.repos, context, {
			month: FEBRUARY,
		});
		expect(overview.missingCents).toBe(2000);

		const change = { id, version: 1, paidDate: "2027-03-10", amountCents: 6000 };
		await updateTransferPayment(app.repos, context, change);
		expect(await february()).toMatchObject({
			payment: { id, version: 2, paidDate: "2027-03-10", amountCents: 6000 },
			settlement: { status: "paid", missingCents: 0 },
		});
		await expect(
			updateTransferPayment(app.repos, context, change),
		).rejects.toMatchObject({ code: "conflict" });
	});

	it("still lists who was paid too much and has nothing left in the month", async () => {
		await receive("2027-02-20", 1000);
		await register({ amountCents: 4400 });
		await setPartnerActive(app.repos, context, { id: mine.partnerId, active: false });
		const receipts = await app.repos.receipts.list(context.clinic.id, {
			from: "2027-02-01",
			to: "2027-02-28",
		});
		for (const { id } of receipts) await deleteReceipt(app.repos, context, { id });

		const { rows, totalCents } = await listPartnerTransfers(app.repos, context, {
			month: FEBRUARY,
		});
		expect(totalCents).toBe(0);
		expect(rows[0]).toMatchObject({
			partner: { name: "Parceira A", active: false },
			transferCents: 0,
			paid: { settlement: { status: "overpaid", excessCents: 4400 } },
		});
	});

	it("is due again once undone, only by who saw the last version", async () => {
		const { id } = await register();
		await expect(
			undoTransferPayment(app.repos, context, { id, version: 2 }),
		).rejects.toMatchObject({ code: "conflict" });
		await undoTransferPayment(app.repos, context, { id, version: 1 });
		expect(await february()).toMatchObject({
			payment: null,
			settlement: { status: "overdue" },
		});
		await expect(
			undoTransferPayment(app.repos, context, { id, version: 1 }),
		).rejects.toMatchObject({ code: "not_found" });
		await register();
	});
});

it("follows the due day of the clinic's settings", async () => {
	await updateClinicSettings(app.repos, context, {
		...context.clinic,
		transferDueDay: 31,
	});
	const fresh = await resolveClinicContext(app.repos, {
		clinicSlug: "exemplo",
		userId: "user-1",
		now: new Date("2027-03-15T15:00:00Z"),
	});
	const { settlement } = await getPartnerReport(app.repos, fresh, {
		month: FEBRUARY,
		partnerId: mine.partnerId,
	});
	expect(settlement).toMatchObject({ status: "due", dueDate: "2027-03-31" });
});

describe("the cash flow", () => {
	const flowOf = (year: number) => getCashFlow(app.repos, context, { year });

	it("moves a paid transfer to the month of the payment, and only that", async () => {
		await receive("2027-03-02", 2000);
		const before = await flowOf(2027);
		expect(before.transfers.cells.slice(0, 3)).toEqual([0, 4000, 800]);
		expect(before.transfers.categories.map((each) => each.label)).toEqual([
			"Comissões sem pagamento registrado",
		]);
		await register();
		const after = await flowOf(2027);
		expect(after.transfers.cells.slice(0, 3)).toEqual([0, 0, 4800]);
		expect(
			after.transfers.categories.map((each) => [each.id, each.cells[MAR]]),
		).toEqual([
			["paid", 4000],
			["commission", 800],
		]);
		expect(after.transfers.totalCents).toBe(before.transfers.totalCents);
		expect(after.balance.totalCents).toBe(before.balance.totalCents);
		expect(after.cumulative.at(-1)).toBe(before.cumulative.at(-1));
		expect(after.inflows).toEqual(before.inflows);
		expect(after.unpaid).toEqual(before.unpaid);
	});

	it("keeps what a short payment lacks in sight, out of the balance", async () => {
		await register({ paidDate: "2027-02-27", amountCents: 3000 });
		const flow = await flowOf(2027);
		expect(flow.transfers.cells.slice(0, 3)).toEqual([0, 3000, 0]);
		expect(flow.unpaid.cells.slice(0, 3)).toEqual([0, 0, 1000]);
		expect(flow.missingTransfersCents).toBe(1000);
		expect(flow.balance.cells[MAR]).toBe(0);
	});

	it("takes a December paid in January out of one year and into the next", async () => {
		await receive("2026-12-20", 5000);
		expect((await flowOf(2026)).transfers.cells[11]).toBe(2000);
		await register({ month: "2026-12", paidDate: "2027-01-10", amountCents: 1500 });
		const [last, current] = [await flowOf(2026), await flowOf(2027)];
		expect(last.transfers.totalCents).toBe(0);
		expect(last.unpaid.totalCents).toBe(0);
		expect(current.transfers.cells[JAN]).toBe(1500);
		expect(current.unpaid.cells[JAN]).toBe(500);
		expect(current.transfers.cells[FEB]).toBe(4000);
	});

	it("changes nothing of the Resumo", async () => {
		const read = async () => [
			await getYearlyStatement(app.repos, context, { year: 2027 }),
			await getMonthStatement(app.repos, context, { month: FEBRUARY }),
			await getMonthStatement(app.repos, context, { month: "2027-03" }),
		];
		const before = await read();
		await register({ amountCents: 1234 });
		expect(await read()).toEqual(before);
	});
});
