import { beforeEach, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import type { Repositories } from "../ports/index.ts";
import {
	createAppointment,
	deleteAppointment,
	getAppointment,
	updateAppointment,
} from "./appointments.ts";
import type { ClinicContext } from "./context.ts";
import { createPatient } from "./patients.ts";
import { createPaymentMethod, renamePaymentMethod } from "./payment-methods.ts";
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
let appointmentId: string;

const appointment = (patientId: string) => ({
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
	({ id: appointmentId } = await createAppointment(
		app.repos,
		context,
		appointment(patient.id),
	));
});

describe("a failure in the middle of a use case leaves nothing written", () => {
	it("registerReceipt", async () => {
		const { repos } = new FailingRepositories(app.repos, "receipts", "receivedFor");
		const receipt = { appointmentId, date: "2027-03-11", amountCents: 10_000 };
		await expect(registerReceipt(repos, context, receipt)).rejects.toThrow(
			"receipts.receivedFor failed",
		);
		const month = await listReceipts(app.repos, context, { month: "2027-03" });
		expect(month.receipts).toEqual([]);
	});

	it("updateReceipt and deleteReceipt", async () => {
		const { id } = await registerReceipt(app.repos, context, {
			appointmentId,
			date: "2027-03-11",
			amountCents: 10_000,
		});
		const { repos } = new FailingRepositories(app.repos, "receipts", "receivedFor");
		const change = { id, version: 1, date: "2027-03-12", amountCents: 5000 };
		await expect(updateReceipt(repos, context, change)).rejects.toThrow("failed");
		await expect(deleteReceipt(repos, context, { id })).rejects.toThrow("failed");
		const detail = await getAppointment(app.repos, context, { id: appointmentId });
		expect(detail.receipts).toMatchObject([
			{ date: "2027-03-11", amountCents: 10_000 },
		]);
	});

	it("renamePaymentMethod", async () => {
		const { id } = await createPaymentMethod(app.repos, context, { name: "Pix" });
		const { repos } = new FailingRepositories(app.repos, "paymentMethods", "update");
		await expect(
			renamePaymentMethod(repos, context, { id, name: "Dinheiro" }),
		).rejects.toThrow("paymentMethods.update failed");
		expect(await app.repos.paymentMethods.list(context.clinic.id)).toMatchObject([
			{ id, name: "Pix" },
		]);
	});

	it("createAppointment, updateAppointment and deleteAppointment run inside one transaction each", async () => {
		const detail = await getAppointment(app.repos, context, { id: appointmentId });
		const patientId = detail.appointment.patientId ?? "";
		const failing = (method: string) =>
			new FailingRepositories(app.repos, "appointments", method).repos;
		await expect(
			createAppointment(failing("insert"), context, appointment(patientId)),
		).rejects.toThrow("appointments.insert failed");
		await expect(
			updateAppointment(failing("update"), context, {
				id: appointmentId,
				version: 1,
				...appointment(patientId),
				amountCents: 1,
			}),
		).rejects.toThrow("appointments.update failed");
		await expect(
			deleteAppointment(failing("delete"), context, { id: appointmentId }),
		).rejects.toThrow("appointments.delete failed");
		const after = await getAppointment(app.repos, context, { id: appointmentId });
		expect(after.appointment.amountCents).toBe(40_000);
	});
});
