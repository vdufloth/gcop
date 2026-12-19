import { beforeEach, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import type { ClinicContext } from "./context.ts";
import { createEntry, getEntry } from "./entries.ts";
import { createPartner } from "./partners.ts";
import { createPatient } from "./patients.ts";
import { createPaymentMethod, setPaymentMethodActive } from "./payment-methods.ts";
import {
	deleteReceipt,
	listReceipts,
	registerReceipt,
	updateReceipt,
} from "./receipts.ts";

let app: TestApp;
let context: ClinicContext;
let other: ClinicContext;
let entryId: string;
let pixId: string;
let foreignMethodId: string;

/** An entry of 400,00 with invoice (6%) and a 40% partner, in `clinic`. */
async function seedEntry(clinic: ClinicContext): Promise<string> {
	const patient = await createPatient(app.repos, clinic, { name: "Paciente Teste" });
	if (patient.status !== "created") throw new Error("Patient was not created");
	const partner = await createPartner(app.repos, clinic, {
		name: "Parceira A",
		commissionRateBps: 4000,
	});
	const entry = await createEntry(app.repos, clinic, {
		kind: "appointment",
		date: "2027-03-10",
		patientId: patient.id,
		partnerId: partner.id,
		amountCents: 40_000,
		hasInvoice: true,
	});
	return entry.id;
}

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	other = await app.seedClinic("outra", "user-2");
	entryId = await seedEntry(context);
	({ id: pixId } = await createPaymentMethod(app.repos, context, { name: "Pix" }));
	({ id: foreignMethodId } = await createPaymentMethod(app.repos, other, {
		name: "Pix",
	}));
});

describe("registerReceipt", () => {
	it("moves the entry from open to partial to paid", async () => {
		const first = await registerReceipt(app.repos, context, {
			entryId,
			date: "2027-03-10",
			amountCents: 15_000,
			paymentMethodId: pixId,
		});
		expect(first.settlement).toEqual({
			receivedCents: 15_000,
			openCents: 25_000,
			overpaidCents: 0,
			status: "partial",
		});
		const second = await registerReceipt(app.repos, context, {
			entryId,
			date: "2027-04-02",
			amountCents: 25_000,
		});
		expect(second.settlement).toMatchObject({ openCents: 0, status: "paid" });
	});

	it("allows receiving more than the balance (overpayment)", async () => {
		const result = await registerReceipt(app.repos, context, {
			entryId,
			date: "2027-03-10",
			amountCents: 41_000,
		});
		expect(result.settlement).toEqual({
			receivedCents: 41_000,
			openCents: 0,
			overpaidCents: 1000,
			status: "paid",
		});
	});

	it("rejects zero, negative and fractional amounts and invalid dates", async () => {
		const attempt = (changes: { amountCents?: number; date?: string }) =>
			registerReceipt(app.repos, context, {
				entryId,
				date: "2027-03-10",
				amountCents: 100,
				...changes,
			});
		const positive = "O valor do recebimento deve ser maior que zero.";
		await expect(attempt({ amountCents: 0 })).rejects.toThrow(positive);
		await expect(attempt({ amountCents: -5 })).rejects.toThrow(positive);
		await expect(attempt({ amountCents: 1.5 })).rejects.toThrow("Valor inválido.");
		await expect(attempt({ date: "2027-02-30" })).rejects.toThrow("Data inválida.");
	});

	it("rejects an inactive payment method", async () => {
		await setPaymentMethodActive(app.repos, context, { id: pixId, active: false });
		await expect(
			registerReceipt(app.repos, context, {
				entryId,
				date: "2027-03-10",
				amountCents: 100,
				paymentMethodId: pixId,
			}),
		).rejects.toThrow("Essa forma de pagamento está inativa.");
	});
});

describe("updateReceipt and deleteReceipt", () => {
	let receiptId: string;

	beforeEach(async () => {
		({ id: receiptId } = await registerReceipt(app.repos, context, {
			entryId,
			date: "2027-03-10",
			amountCents: 15_000,
			paymentMethodId: pixId,
			notes: "Sinal",
		}));
	});

	it("changes date, amount, payment method and notes", async () => {
		const result = await updateReceipt(app.repos, context, {
			id: receiptId,
			version: 1,
			date: "2027-03-12",
			amountCents: 40_000,
			paymentMethodId: null,
			notes: "",
		});
		expect(result.settlement.status).toBe("paid");
		const { receipts } = await getEntry(app.repos, context, { id: entryId });
		expect(receipts).toMatchObject([
			{
				id: receiptId,
				date: "2027-03-12",
				amountCents: 40_000,
				paymentMethodId: null,
				paymentMethodName: null,
				notes: null,
			},
		]);
	});

	it("rejects a zero amount on edit", async () => {
		await expect(
			updateReceipt(app.repos, context, {
				id: receiptId,
				version: 1,
				date: "2027-03-10",
				amountCents: 0,
			}),
		).rejects.toThrow("O valor do recebimento deve ser maior que zero.");
	});

	it("keeps a payment method that became inactive after the receipt", async () => {
		await setPaymentMethodActive(app.repos, context, { id: pixId, active: false });
		await updateReceipt(app.repos, context, {
			id: receiptId,
			version: 1,
			date: "2027-03-10",
			amountCents: 16_000,
			paymentMethodId: pixId,
		});
		const { receipts } = await getEntry(app.repos, context, { id: entryId });
		expect(receipts).toMatchObject([{ amountCents: 16_000, paymentMethodName: "Pix" }]);
	});

	it("deleting reopens the entry", async () => {
		const result = await deleteReceipt(app.repos, context, { id: receiptId });
		expect(result.settlement).toEqual({
			receivedCents: 0,
			openCents: 40_000,
			overpaidCents: 0,
			status: "open",
		});
		await expect(
			deleteReceipt(app.repos, context, { id: receiptId }),
		).rejects.toMatchObject({ code: "not_found" });
	});
});

describe("listReceipts", () => {
	it("lists a month newest first with the cash-basis breakdown and totals", async () => {
		await registerReceipt(app.repos, context, {
			entryId,
			date: "2027-03-10",
			amountCents: 15_000,
			paymentMethodId: pixId,
		});
		await registerReceipt(app.repos, context, {
			entryId,
			date: "2027-03-25",
			amountCents: 5000,
		});
		await registerReceipt(app.repos, context, {
			entryId,
			date: "2027-04-02",
			amountCents: 20_000,
		});

		const march = await listReceipts(app.repos, context, { month: "2027-03" });
		expect(march.receipts).toMatchObject([
			{ date: "2027-03-25", amountCents: 5000, paymentMethodName: null },
			{
				date: "2027-03-10",
				amountCents: 15_000,
				paymentMethodName: "Pix",
				partnerName: "Parceira A",
				entry: { patientName: "Paciente Teste", receivedCents: 40_000 },
				breakdown: { taxCents: 900, commissionCents: 6000, profitCents: 8100 },
			},
		]);
		expect(march.totals).toEqual({
			count: 2,
			receivedCents: 20_000,
			taxCents: 1200,
			commissionCents: 8000,
			profitCents: 10_800,
		});
		// Without a month: the one of the context's today (15/03/2027).
		expect(await listReceipts(app.repos, context)).toEqual(march);
		const april = await listReceipts(app.repos, context, { month: "2027-04" });
		expect(april.totals).toMatchObject({ count: 1, receivedCents: 20_000 });
	});
});

describe("tenant isolation", () => {
	let receiptId: string;

	beforeEach(async () => {
		({ id: receiptId } = await registerReceipt(app.repos, context, {
			entryId,
			date: "2027-03-10",
			amountCents: 15_000,
		}));
	});

	it("does not let another clinic attach a receipt to the entry", async () => {
		await expect(
			registerReceipt(app.repos, other, {
				entryId,
				date: "2027-03-10",
				amountCents: 100,
			}),
		).rejects.toMatchObject({ code: "not_found" });
	});

	it("does not let another clinic read, edit or delete a receipt", async () => {
		const month = await listReceipts(app.repos, other, { month: "2027-03" });
		expect(month.receipts).toEqual([]);
		expect(await app.repos.receipts.findById(other.clinic.id, receiptId)).toBeNull();
		expect(await app.repos.receipts.list(other.clinic.id, { entryId })).toEqual([]);
		expect(await app.repos.receipts.receivedFor(other.clinic.id, entryId)).toBe(0);
		const foreignEdit = {
			id: receiptId,
			version: 1,
			date: "2027-03-10",
			amountCents: 1,
		};
		await expect(updateReceipt(app.repos, other, foreignEdit)).rejects.toMatchObject({
			code: "not_found",
		});
		await expect(
			deleteReceipt(app.repos, other, { id: receiptId }),
		).rejects.toMatchObject({ code: "not_found" });
		// The repository itself filters by clinic too.
		await app.repos.receipts.delete(other.clinic.id, receiptId);
		const foreignChanges = {
			date: "2027-03-10",
			amountCents: 1,
			paymentMethodId: null,
			notes: null,
		};
		await app.repos.receipts.update(other.clinic.id, receiptId, foreignChanges, 1);
		const { receipts } = await getEntry(app.repos, context, { id: entryId });
		expect(receipts).toMatchObject([{ id: receiptId, amountCents: 15_000 }]);
	});

	it("refuses a payment method of another clinic", async () => {
		const foreign = { code: "invalid", message: "Forma de pagamento não encontrada." };
		await expect(
			registerReceipt(app.repos, context, {
				entryId,
				date: "2027-03-10",
				amountCents: 100,
				paymentMethodId: foreignMethodId,
			}),
		).rejects.toMatchObject(foreign);
		await expect(
			updateReceipt(app.repos, context, {
				id: receiptId,
				version: 1,
				date: "2027-03-10",
				amountCents: 100,
				paymentMethodId: foreignMethodId,
			}),
		).rejects.toMatchObject(foreign);
	});
});
