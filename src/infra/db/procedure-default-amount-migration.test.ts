import { expect, it } from "vitest";
import {
	everything,
	insert,
	seedRegistry,
	stamps,
	withTransferPayments,
} from "../../test-support/old-rows.ts";
import { databaseAt } from "../../test-support/old-schema.ts";
import { runMigrations } from "./migrate.ts";
import { createPaymentMethodRepository } from "./repositories/payment-method.ts";
import { createProcedureRepository } from "./repositories/procedure.ts";

/* Migration 0012: the usual price of a procedure, which none of the old ones has. */

it("adds the price empty to every procedure and changes nothing else", async () => {
	const db = databaseAt("0011_follow_up_closed_on");
	seedRegistry(db);
	const names = ["Restauração", "Avaliação", "Limpeza"];
	for (const table of ["procedures", "payment_methods"]) {
		names.forEach((name, index) => {
			insert(db, table, {
				id: `${table}-${index}`,
				clinic_id: "c1",
				name,
				name_key: name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase(),
				sort_order: index + 1,
				active: index === 2 ? 0 : 1,
				...stamps,
				updated_at: 1000 + index,
			});
		});
	}
	insert(db, "appointments", {
		id: "app",
		clinic_id: "c1",
		patient_id: "pat",
		procedure_id: "procedures-0",
		date: "2027-02-03",
		amount_cents: 200_000,
		has_invoice: 1,
		tax_rate_bps: 600,
		commission_rate_bps: 4000,
		material_cents: 1500,
		version: 2,
		...stamps,
	});
	insert(db, "invoices", {
		id: "inv",
		clinic_id: "c1",
		appointment_id: "app",
		issue_date: "2027-02-04",
		amount_cents: 200_000,
		tax_rate_bps: 600,
		version: 1,
		...stamps,
	});
	const before = everything(db);
	expect(before.procedures).toHaveLength(3);

	runMigrations(db);

	expect(everything(db)).toEqual({
		...withTransferPayments(before),
		procedures: before.procedures?.map((row) => ({
			...row,
			default_amount_cents: null,
		})),
	});
	// The app reads them, now by name; the old order stays only in the column.
	expect(await createProcedureRepository(db).list("c1")).toEqual([
		{ id: "procedures-1", name: "Avaliação", active: true, defaultAmountCents: null },
		{ id: "procedures-2", name: "Limpeza", active: false, defaultAmountCents: null },
		{ id: "procedures-0", name: "Restauração", active: true, defaultAmountCents: null },
	]);
	const methods = await createPaymentMethodRepository(db).list("c1");
	expect(methods.map((method) => method.name)).toEqual([
		"Avaliação",
		"Limpeza",
		"Restauração",
	]);
});
