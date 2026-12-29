import { describe, expect, it } from "vitest";
import type { ClinicContext } from "../../core/use-cases/context.ts";
import { markPastTransfersPaid } from "../../core/use-cases/past-transfers.ts";
import {
	getMonthStatement,
	getYearlyStatement,
} from "../../core/use-cases/summaries.ts";
import {
	registerTransferPayment,
	undoTransferPayment,
	updateTransferPayment,
} from "../../core/use-cases/transfer-payments.ts";
import {
	everything,
	insert,
	seedRegistry,
	stamps,
	withTransferPayments,
} from "../../test-support/old-rows.ts";
import { databaseAt } from "../../test-support/old-schema.ts";
import { createTestApp } from "../../test-support/test-app.ts";
import type { Db } from "./client.ts";
import { runMigrations } from "./migrate.ts";
import { createRepositories } from "./repositories/index.ts";

/*
 * Migration 0013 and the step after it: the past transfers become paid, once,
 * from the database that is published (0010) and from the last one (0012).
 */

const TODAY = "2027-03-10";
const base = { clinic_id: "c1", version: 1, ...stamps };

function appointment(db: Db, id: string, date: string, row = {}): void {
	insert(db, "appointments", {
		...base,
		id,
		date,
		patient_id: "pat",
		partner_id: "par",
		amount_cents: 200_000,
		has_invoice: 0,
		tax_rate_bps: 600,
		commission_rate_bps: 4000,
		material_cents: 0,
		...row,
	});
}

function receipt(db: Db, id: string, appointmentId: string, date: string, row = {}) {
	insert(db, "receipts", {
		...base,
		id,
		appointment_id: appointmentId,
		date,
		amount_cents: 10_000,
		partner_id: "par",
		commission_rate_bps: 4000,
		...row,
	});
}

/**
 * Commission of December and January, material of February, a March that is
 * not over; and what belongs to no one or is not a transfer yet.
 */
function oldDatabase(tag: string): Db {
	const db = databaseAt(tag);
	seedRegistry(db);
	insert(db, "clinics", {
		...stamps,
		id: "c2",
		slug: "outra",
		name: "Clínica Outra",
		time_zone: "America/Sao_Paulo",
		tax_rate_bps: 600,
		follow_up_alert_days: 7,
		theme: "menta",
	});
	appointment(db, "a1", "2026-12-05");
	appointment(db, "a2", "2027-02-03", { material_cents: 1500 });
	appointment(db, "a3", "2027-02-04", { partner_id: null, material_cents: 900 });
	receipt(db, "r1", "a1", "2026-12-05");
	receipt(db, "r2", "a1", "2027-01-20", { amount_cents: 333 });
	receipt(db, "r3", "a2", "2027-03-02");
	receipt(db, "r4", "a3", "2027-01-05", { partner_id: null, commission_rate_bps: 0 });
	return db;
}

async function convert(db: Db, today = TODAY) {
	const repos = createRepositories(db);
	const results = [];
	for (const clinic of await repos.clinics.listAll()) {
		results.push([clinic.id, await markPastTransfersPaid(repos, clinic, today)]);
	}
	return Object.fromEntries(results) as Record<string, { marked: number } | null>;
}

const payments = (db: Db) =>
	db.$client
		.prepare(
			"select partner_id, month, paid_date, amount_cents, version from transfer_payments order by month",
		)
		.all();

const paid = (month: string, paid_date: string, amount_cents: number, version = 1) => ({
	partner_id: "par",
	month,
	paid_date,
	amount_cents,
	version,
});

const MARKED = [
	paid("2026-12", "2027-01-10", 4000),
	paid("2027-01", "2027-02-10", 133),
	paid("2027-02", "2027-03-10", 1500),
];

async function contextOf(db: Db, today = TODAY): Promise<ClinicContext> {
	const clinic = await createRepositories(db).clinics.findBySlug("exemplo");
	if (!clinic) throw new Error("no clinic");
	return { clinic, userId: "u1", role: "admin", today } as ClinicContext;
}

describe.each(["0010_appointments", "0012_procedure_default_amount"])(
	"from %s",
	(tag) => {
		it("adds the new columns and table, and changes nothing else", () => {
			const db = oldDatabase(tag);
			const before = everything(db);
			runMigrations(db);
			const after = everything(db);
			expect(Object.keys(after)).toEqual(
				Object.keys(withTransferPayments(before)).sort(),
			);
			for (const [table, rows] of Object.entries(withTransferPayments(before))) {
				// From 0010, the migrations between add empty columns of their own.
				expect(after[table], table).toHaveLength(rows.length);
				expect(after[table], table).toMatchObject(rows);
			}
		});

		it("marks as paid on the due date every transfer already due, and only that", async () => {
			const db = oldDatabase(tag);
			runMigrations(db);
			const before = everything(db);
			expect(await convert(db)).toEqual({ c1: { marked: 3 }, c2: { marked: 0 } });
			expect(payments(db)).toEqual(MARKED);

			const { transfer_payments: _, clinics, ...rest } = everything(db);
			const { transfer_payments: __, clinics: oldClinics, ...oldRest } = before;
			expect(rest).toEqual(oldRest);
			expect(clinics).toEqual(
				oldClinics?.map((row) => ({
					...row,
					past_transfers_marked: 1,
					updated_at: expect.any(Number),
				})),
			);
		});

		it("does it once: a second run changes nothing", async () => {
			const db = oldDatabase(tag);
			runMigrations(db);
			await convert(db);
			const before = everything(db);
			runMigrations(db);
			expect(await convert(db, "2027-12-31")).toEqual({ c1: null, c2: null });
			expect(everything(db)).toEqual(before);
		});
	},
);

it("respects what people did after the first run", async () => {
	const db = oldDatabase("0010_appointments");
	runMigrations(db);
	await convert(db);
	const repos = createRepositories(db);
	const context = await contextOf(db);
	const [december, january] = await Promise.all(
		["2026-12", "2027-01"].map((month) =>
			repos.transferPayments.findOf("c1", "par", month),
		),
	);
	if (!december || !january) throw new Error("not marked");
	await undoTransferPayment(repos, context, { id: december.id, version: 1 });
	await updateTransferPayment(repos, context, {
		id: january.id,
		version: 1,
		paidDate: "2027-02-05",
		amountCents: 100,
	});

	// A month later March is due, and nobody marked it.
	expect(await convert(db, "2027-04-20")).toEqual({ c1: null, c2: null });
	expect(payments(db)).toEqual([paid("2027-01", "2027-02-05", 100, 2), MARKED[2]]);
});

it("leaves out what is due tomorrow", async () => {
	const db = oldDatabase("0010_appointments");
	runMigrations(db);
	expect(await convert(db, "2027-03-09")).toMatchObject({ c1: { marked: 2 } });
});

it("leaves the Resumo as it was", async () => {
	const db = oldDatabase("0010_appointments");
	runMigrations(db);
	const repos = createRepositories(db);
	const context = await contextOf(db);
	const read = async () => [
		await getYearlyStatement(repos, context, { year: 2026 }),
		await getYearlyStatement(repos, context, { year: 2027 }),
		await getMonthStatement(repos, context, { month: "2027-02" }),
	];
	const before = await read();
	await convert(db);
	expect(await read()).toEqual(before);
});

it("has nothing to mark in a clinic created later", async () => {
	const app = createTestApp();
	const { clinic } = await app.seedClinic("nova", "user-1");
	expect(await markPastTransfersPaid(app.repos, clinic, TODAY)).toBeNull();
});

it("lets the first registered payment stand beside the marked ones", async () => {
	const db = oldDatabase("0010_appointments");
	runMigrations(db);
	await convert(db);
	const input = {
		partnerId: "par",
		month: "2027-03",
		paidDate: TODAY,
		amountCents: 4000,
	};
	await registerTransferPayment(createRepositories(db), await contextOf(db), input);
	expect(payments(db)).toHaveLength(4);
});

it("leaves nothing of a clinic it could not finish, and completes it the next time", async () => {
	const db = oldDatabase("0010_appointments");
	runMigrations(db);
	const before = everything(db);
	// The last of the three payments fails, after two were written.
	db.$client.exec(
		`create trigger refuse before insert on transfer_payments when new.month = '2027-02'
		 begin select raise(abort, 'refused'); end`,
	);
	await expect(convert(db)).rejects.toThrow();
	expect(everything(db)).toEqual(before);
	expect(await createRepositories(db).clinics.arePastTransfersMarked("c1")).toBe(false);

	db.$client.exec("drop trigger refuse");
	expect(await convert(db)).toEqual({ c1: { marked: 3 }, c2: { marked: 0 } });
	expect(payments(db)).toEqual(MARKED);
});
