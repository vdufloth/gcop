import { beforeEach, describe, expect, it } from "vitest";
import {
	type RevenueFixture,
	seedAppointment,
	seedInvoice,
	seedRevenueFixture,
} from "../../test-support/revenue-fixtures.ts";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import type { ClinicContext } from "./context.ts";
import { createInvoice } from "./invoices.ts";
import {
	type CreateOtherRevenueInput,
	createOtherRevenue,
	deleteOtherRevenue,
	listExpectedRevenue,
	type ReceiveOtherRevenueInput,
	receiveOtherRevenue,
	undoOtherRevenue,
	updateOtherRevenue,
} from "./other-revenues.ts";
import { updatePartner } from "./partners.ts";
import { setPayerActive } from "./payers.ts";
import { deleteReceipt, listReceipts } from "./receipts.ts";

let app: TestApp;
let context: ClinicContext;
let mine: RevenueFixture;

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	mine = await seedRevenueFixture(app, context);
});

/** 2.000,00 expected on 05/03/2027 (today is 15/03), with invoice, unless overridden. */
function revenueOf(overrides: Partial<CreateOtherRevenueInput> = {}) {
	return {
		payerId: mine.payerId,
		description: "Horas de março",
		expectedDate: "2027-03-05",
		amountCents: 200_000,
		hasInvoice: true,
		...overrides,
	};
}

async function create(overrides: Partial<CreateOtherRevenueInput> = {}) {
	return (await createOtherRevenue(app.repos, context, revenueOf(overrides))).id;
}

/** Received on 10/03/2027 in full, unless overridden. */
function receive(id: string, overrides: Partial<ReceiveOtherRevenueInput> = {}) {
	return receiveOtherRevenue(app.repos, context, {
		id,
		version: 1,
		date: "2027-03-10",
		amountCents: 200_000,
		...overrides,
	});
}

const stored = (id: string) => app.repos.otherRevenues.findById(context.clinic.id, id);
const march = () => listReceipts(app.repos, context, { month: "2027-03" });
const expected = () => listExpectedRevenue(app.repos, context);

describe("createOtherRevenue", () => {
	it("keeps expected money out of the receipts, and says when it is late", async () => {
		const late = await create();
		const today = await create({ expectedDate: "2027-03-15", amountCents: 50_000 });
		const { items, totalCents } = await expected();
		expect(items.map(({ id, overdue }) => [id, overdue])).toEqual([
			[late, true],
			[today, false],
		]);
		expect(totalCents).toBe(250_000);
		expect((await march()).receipts).toEqual([]);
	});

	it("registers what already arrived as a receipt of its payer", async () => {
		const id = await create({
			date: "2027-03-09",
			expectedDate: null,
			partnerId: mine.partnerId,
		});
		const list = await march();
		expect(list.receipts).toMatchObject([
			{
				id,
				source: {
					of: "other",
					payerName: "Prefeitura Exemplo",
					description: "Horas de março",
					hasInvoice: true,
				},
				commissionCents: 80_000,
			},
		]);
		expect(list.totals.receivedCents).toBe(200_000);
		expect((await expected()).items).toEqual([]);
	});

	it("registers a new payer together, or nothing when the name is taken", async () => {
		const id = await create({ payerId: null, newPayerName: "Empresa Teste" });
		expect(await stored(id)).toMatchObject({ payerName: "Empresa Teste" });
		await expect(
			create({ payerId: null, newPayerName: "PREFEITURA exemplo" }),
		).rejects.toThrow("Já existe um pagador com esse nome.");
		expect((await expected()).items).toHaveLength(1);
	});

	it("is harmless when repeated with the same id", async () => {
		const id = crypto.randomUUID();
		await create({ id });
		await create({ id, amountCents: 1 });
		expect((await expected()).totalCents).toBe(200_000);
	});

	it("refuses a missing date, a zero amount, no payer or an inactive one", async () => {
		await expect(create({ expectedDate: null })).rejects.toThrow("data prevista");
		await expect(create({ amountCents: 0 })).rejects.toThrow("maior que zero");
		await expect(create({ payerId: null })).rejects.toThrow("Escolha o pagador.");
		await setPayerActive(app.repos, context, { id: mine.payerId, active: false });
		await expect(create()).rejects.toThrow("Esse pagador está inativo.");
	});
});

describe("receiveOtherRevenue", () => {
	it("moves the money to the receipts, with the terms frozen at creation", async () => {
		const id = await create({ partnerId: mine.partnerId });
		await updatePartner(app.repos, context, {
			id: mine.partnerId,
			name: "Parceira A",
			commissionRateBps: 5000,
		});
		await receive(id);
		const [receipt] = (await march()).receipts;
		expect(receipt).toMatchObject({
			date: "2027-03-10",
			terms: { commissionRateBps: 4000 },
			source: { expectedDate: "2027-03-05" },
		});
		expect((await expected()).items).toEqual([]);
	});

	it("keeps the rest expected, once, when asked to", async () => {
		const id = await create();
		const restId = crypto.randomUUID();
		await receive(id, { amountCents: 150_000, keepRest: true, restId });
		await expect(
			receive(id, { amountCents: 150_000, keepRest: true, restId }),
		).rejects.toMatchObject({ code: "conflict" });
		expect((await expected()).items).toMatchObject([
			{ id: restId, amountCents: 50_000, expectedDate: "2027-03-05" },
		]);
		expect((await march()).totals.receivedCents).toBe(150_000);
	});

	it("gives up the rest otherwise, and has none when more arrived", async () => {
		await receive(await create(), { amountCents: 150_000 });
		await receive(await create(), { amountCents: 250_000, keepRest: true });
		expect((await expected()).items).toEqual([]);
	});

	it("refuses what was already received", async () => {
		const id = await create();
		await receive(id);
		await expect(receive(id, { version: 2 })).rejects.toThrow("já foi recebido");
	});
});

describe("undoOtherRevenue", () => {
	it("puts the money back as expected, on its old date or the day it arrived", async () => {
		const planned = await create();
		await receive(planned);
		const direct = await create({ date: "2027-03-09", expectedDate: null });
		await undoOtherRevenue(app.repos, context, { id: planned, version: 2 });
		await undoOtherRevenue(app.repos, context, { id: direct, version: 1 });
		const { items } = await expected();
		expect(items.map(({ id, expectedDate }) => [id, expectedDate])).toEqual([
			[planned, "2027-03-05"],
			[direct, "2027-03-09"],
		]);
		expect((await march()).receipts).toEqual([]);
	});
});

describe("updateOtherRevenue", () => {
	/** The record as its form sends it back, plus the changes. */
	async function edit(id: string, changes: Record<string, unknown>) {
		const record = await stored(id);
		await updateOtherRevenue(app.repos, context, {
			...record,
			terms: null,
			...changes,
		});
	}

	it("changes partner and commission while expected", async () => {
		const id = await create();
		await edit(id, { hasInvoice: false, terms: { partnerId: mine.partnerId } });
		expect(await stored(id)).toMatchObject({
			version: 2,
			hasInvoice: false,
			terms: { partnerId: mine.partnerId, commissionRateBps: 4000 },
		});
	});

	it("keeps the terms of what arrived, and changes the rest", async () => {
		const id = await create({ partnerId: mine.partnerId });
		await receive(id);
		await expect(edit(id, { terms: { partnerId: null } })).rejects.toThrow(
			"não mudam depois de recebido",
		);
		await edit(id, { amountCents: 190_000, hasInvoice: false });
		expect(await stored(id)).toMatchObject({
			amountCents: 190_000,
			hasInvoice: false,
			terms: { partnerId: mine.partnerId, commissionRateBps: 4000 },
		});
	});

	it("neither receives nor undoes, and refuses an old version", async () => {
		const id = await create();
		await expect(edit(id, { date: "2027-03-10" })).rejects.toThrow("Recebi");
		await edit(id, { notes: "a" });
		await expect(edit(id, { version: 1 })).rejects.toMatchObject({ code: "conflict" });
	});

	it("keeps a payer that became inactive", async () => {
		const id = await create();
		await setPayerActive(app.repos, context, { id: mine.payerId, active: false });
		await edit(id, { notes: "a" });
		expect(await stored(id)).toMatchObject({ notes: "a" });
	});
});

describe("what was invoiced of it, in the lists", () => {
	const issue = (revenueId: string, amountCents: number) =>
		createInvoice(app.repos, context, {
			source: { of: "other", revenueId },
			issueDate: "2027-03-15",
			amountCents,
		});

	it("adds up its own invoices, without repeating the revenue or its value", async () => {
		const none = await create({ expectedDate: "2027-03-05" });
		const some = await create({ expectedDate: "2027-03-06" });
		await issue(some, 50_000);
		await issue(some, 30_000);
		// An appointment's invoice is nobody else's.
		await seedInvoice(app, context, await seedAppointment(app, context, mine));

		const { items, totalCents } = await expected();
		expect(items.map(({ id, invoiced }) => [id, invoiced])).toEqual([
			[none, { count: 0, amountCents: 0 }],
			[some, { count: 2, amountCents: 80_000 }],
		]);
		expect(totalCents).toBe(400_000);
	});

	it("comes with what already arrived too, and the month's totals stay", async () => {
		const id = await create({ date: "2027-03-09", partnerId: mine.partnerId });
		const before = (await march()).totals;
		await issue(id, 150_000);
		await issue(id, 50_000);
		const { receipts, totals } = await march();
		expect(receipts).toHaveLength(1);
		expect(receipts[0]?.source).toMatchObject({
			invoiced: { count: 2, amountCents: 200_000 },
		});
		expect(totals).toEqual(before);
	});
});

describe("isolation", () => {
	it("hides other revenue from another clinic", async () => {
		const id = await create();
		const other = await app.seedClinic("outra", "user-2");
		const input = { id, version: 1 };
		const missing = { code: "not_found" };
		await expect(
			receiveOtherRevenue(app.repos, other, {
				...input,
				date: "2027-03-10",
				amountCents: 1,
			}),
		).rejects.toMatchObject(missing);
		await expect(undoOtherRevenue(app.repos, other, input)).rejects.toMatchObject(
			missing,
		);
		await expect(deleteOtherRevenue(app.repos, other, input)).rejects.toMatchObject(
			missing,
		);
		await expect(
			createOtherRevenue(app.repos, other, revenueOf()),
		).rejects.toMatchObject({ code: "invalid" });
		expect((await listExpectedRevenue(app.repos, other)).items).toEqual([]);
	});

	it("does not mix with the receipts of appointments", async () => {
		const id = await create({ date: "2027-03-09" });
		await expect(deleteReceipt(app.repos, context, { id })).rejects.toMatchObject({
			code: "not_found",
		});
		const appointmentId = await seedAppointment(app, context, mine, {
			receivedNow: { amountCents: 100 },
		});
		const paid = (await march()).receipts.find(
			(item) => item.source.of === "appointment",
		);
		expect(paid?.source).toMatchObject({ appointmentId });
		await expect(
			deleteOtherRevenue(app.repos, context, { id: paid?.id, version: 1 }),
		).rejects.toMatchObject({ code: "not_found" });
		await deleteOtherRevenue(app.repos, context, { id, version: 1 });
		expect((await march()).receipts).toHaveLength(1);
	});
});
