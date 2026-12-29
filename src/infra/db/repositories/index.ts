import type { Repositories } from "../../../core/ports/index.ts";
import { type Db, withConnection, withTransaction } from "../client.ts";
import { createAppointmentRepository } from "./appointment.ts";
import { createChartOfAccountsRepository } from "./chart-of-accounts.ts";
import { createClinicRepository } from "./clinic.ts";
import { createClinicLogoRepository } from "./clinic-logo.ts";
import { createClinicalNoteRepository } from "./clinical-note.ts";
import { createExpenseRepository } from "./expense.ts";
import { createExpenseSeriesRepository } from "./expense-series.ts";
import { createFixedCostRepository } from "./fixed-cost.ts";
import { createFollowUpRepository } from "./follow-up.ts";
import { createHealthFormRepository } from "./health-form.ts";
import { createInvoiceRepository } from "./invoice.ts";
import { createOtherRevenueRepository } from "./other-revenue.ts";
import { createPartnerRepository } from "./partner.ts";
import { createPatientRepository } from "./patient.ts";
import { createPayerRepository } from "./payer.ts";
import { createPaymentMethodRepository } from "./payment-method.ts";
import { createProcedureRepository } from "./procedure.ts";
import { createReceiptRepository } from "./receipt.ts";
import { createToothRecordRepository } from "./tooth-record.ts";
import { createTransferPaymentRepository } from "./transfer-payment.ts";

type AggregateRepositories = Omit<Repositories, "transaction">;

function aggregateRepositories(db: Db): AggregateRepositories {
	return {
		clinics: createClinicRepository(db),
		clinicLogos: createClinicLogoRepository(db),
		partners: createPartnerRepository(db),
		procedures: createProcedureRepository(db),
		paymentMethods: createPaymentMethodRepository(db),
		patients: createPatientRepository(db),
		payers: createPayerRepository(db),
		appointments: createAppointmentRepository(db),
		receipts: createReceiptRepository(db),
		otherRevenues: createOtherRevenueRepository(db),
		invoices: createInvoiceRepository(db),
		followUps: createFollowUpRepository(db),
		healthForms: createHealthFormRepository(db),
		clinicalNotes: createClinicalNoteRepository(db),
		toothRecords: createToothRecordRepository(db),
		fixedCosts: createFixedCostRepository(db),
		chartOfAccounts: createChartOfAccountsRepository(db),
		expenses: createExpenseRepository(db),
		expenseSeries: createExpenseSeriesRepository(db),
		transferPayments: createTransferPaymentRepository(db),
	};
}

type AsyncMethod = (...args: never[]) => Promise<unknown>;

/** The same repository, with every method kept out of open transactions. */
function outsideTransactions<Repository extends object>(
	db: Db,
	repository: Repository,
): Repository {
	const gated = Object.entries(repository).map(([name, method]) => [
		name,
		(...args: never[]) =>
			withConnection(db, () => (method as AsyncMethod).apply(repository, args)),
	]);
	return Object.fromEntries(gated) as Repository;
}

/**
 * Drizzle implementation of the persistence ports, one file per aggregate.
 *
 * Outside a transaction every repository method waits for any open transaction
 * to finish (the process has one connection). Inside `transaction`, the
 * repositories handed to the work run directly on that transaction.
 *
 * Example: `createRepositories(getDb()).partners.list(clinicId)`.
 */
export function createRepositories(db: Db): Repositories {
	const direct = aggregateRepositories(db);
	const inTransaction: Repositories = {
		...direct,
		transaction: (work) => work(inTransaction),
	};
	const gatedEntries = Object.entries(direct).map(([name, repository]) => [
		name,
		outsideTransactions(db, repository),
	]);
	return {
		...(Object.fromEntries(gatedEntries) as AggregateRepositories),
		transaction: (work) => withTransaction(db, () => work(inTransaction)),
	};
}
