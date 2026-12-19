import { beforeEach, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import type { Repositories } from "../ports/index.ts";
import type { ClinicContext } from "./context.ts";
import { createEntry, deleteEntry, getEntry, updateEntry } from "./entries.ts";
import { createPatient } from "./patients.ts";
import { createPaymentMethod } from "./payment-methods.ts";
import {
	deleteReceipt,
	listReceipts,
	registerReceipt,
	updateReceipt,
} from "./receipts.ts";

/**
 * Repositories whose transactions fail at one chosen method, after everything
 * before it ran for real. Stands for a crash in the middle of a use case.
 */
class FailingRepositories {
	readonly repos: Repositories;

	constructor(real: Repositories, aggregate: keyof Repositories, method: string) {
		const failAt = (tx: Repositories): Repositories => ({
			...tx,
			[aggregate]: {
				...tx[aggregate],
				[method]: async () => {
					throw new Error(`${aggregate}.${method} failed`);
				},
			},
		});
		this.repos = {
			...real,
			transaction: (work) => real.transaction((tx) => work(failAt(tx))),
		};
	}
}

let app: TestApp;
let context: ClinicContext;
let entryId: string;

const appointment = (patientId: string) => ({
	kind: "appointment",
	date: "2027-03-10",
	patientId,
	amountCents: 40_000,
	hasInvoice: false,
});

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	const patient = await createPatient(app.repos, context, { name: "Paciente Teste" });
	if (patient.status !== "created") throw new Error("patient not created");
	({ id: entryId } = await createEntry(app.repos, context, appointment(patient.id)));
});

describe("a failure in the middle of a use case leaves nothing written", () => {
	it("registerReceipt", async () => {
		const { repos } = new FailingRepositories(app.repos, "receipts", "receivedFor");
		const receipt = { entryId, date: "2027-03-11", amountCents: 10_000 };
		await expect(registerReceipt(repos, context, receipt)).rejects.toThrow(
			"receipts.receivedFor failed",
		);
		const month = await listReceipts(app.repos, context, { month: "2027-03" });
		expect(month.receipts).toEqual([]);
	});

	it("updateReceipt and deleteReceipt", async () => {
		const { id } = await registerReceipt(app.repos, context, {
			entryId,
			date: "2027-03-11",
			amountCents: 10_000,
		});
		const { repos } = new FailingRepositories(app.repos, "receipts", "receivedFor");
		const change = { id, version: 1, date: "2027-03-12", amountCents: 5000 };
		await expect(updateReceipt(repos, context, change)).rejects.toThrow("failed");
		await expect(deleteReceipt(repos, context, { id })).rejects.toThrow("failed");
		const detail = await getEntry(app.repos, context, { id: entryId });
		expect(detail.receipts).toMatchObject([
			{ date: "2027-03-11", amountCents: 10_000 },
		]);
	});

	it("createPaymentMethod", async () => {
		const { repos } = new FailingRepositories(app.repos, "paymentMethods", "insert");
		await expect(createPaymentMethod(repos, context, { name: "Pix" })).rejects.toThrow(
			"paymentMethods.insert failed",
		);
		expect(await app.repos.paymentMethods.list(context.clinic.id)).toEqual([]);
	});

	it("createEntry, updateEntry and deleteEntry run inside one transaction each", async () => {
		const detail = await getEntry(app.repos, context, { id: entryId });
		const patientId = detail.entry.patientId ?? "";
		const failing = (method: string) =>
			new FailingRepositories(app.repos, "entries", method).repos;
		await expect(
			createEntry(failing("insert"), context, appointment(patientId)),
		).rejects.toThrow("entries.insert failed");
		await expect(
			updateEntry(failing("update"), context, {
				id: entryId,
				version: 1,
				...appointment(patientId),
				amountCents: 1,
			}),
		).rejects.toThrow("entries.update failed");
		await expect(
			deleteEntry(failing("delete"), context, { id: entryId }),
		).rejects.toThrow("entries.delete failed");
		const after = await getEntry(app.repos, context, { id: entryId });
		expect(after.entry.amountCents).toBe(40_000);
	});
});
