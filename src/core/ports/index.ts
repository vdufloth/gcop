/**
 * Persistence contracts, one file per aggregate. Every method takes the clinic
 * id first: there is no way to read or write business data without naming the
 * clinic.
 *
 * Adding an aggregate: create `<aggregate>.ts` here, its implementation in
 * `infra/db/repositories/<aggregate>.ts`, and add one line to `Repositories`
 * below and to `createRepositories`.
 *
 * Ordering by name: a repository that promises "by name" orders by the
 * normalized name (`searchKey`), so accents and case never change the order
 * and it is the same on any database.
 */

import type { AppointmentRepository } from "./appointment.ts";
import type { ChartOfAccountsRepository } from "./chart-of-accounts.ts";
import type { ClinicRepository } from "./clinic.ts";
import type { ClinicLogoRepository } from "./clinic-logo.ts";
import type { ClinicalNoteRepository } from "./clinical-note.ts";
import type { ExpenseRepository } from "./expense.ts";
import type { ExpenseSeriesRepository } from "./expense-series.ts";
import type { FixedCostRepository } from "./fixed-cost.ts";
import type { FollowUpRepository } from "./follow-up.ts";
import type { HealthFormRepository } from "./health-form.ts";
import type { InvoiceRepository } from "./invoice.ts";
import type { OtherRevenueRepository } from "./other-revenue.ts";
import type { PartnerRepository } from "./partner.ts";
import type { PatientRepository } from "./patient.ts";
import type { PayerRepository } from "./payer.ts";
import type { PaymentMethodRepository } from "./payment-method.ts";
import type { ProcedureRepository } from "./procedure.ts";
import type { ReceiptRepository } from "./receipt.ts";
import type { ToothRecordRepository } from "./tooth-record.ts";
import type { TransferPaymentRepository } from "./transfer-payment.ts";

export type * from "./account.ts";
export type * from "./appointment.ts";
export type * from "./chart-of-accounts.ts";
export type * from "./clinic.ts";
export type * from "./clinic-logo.ts";
export type * from "./clinical-note.ts";
export type * from "./expense.ts";
export type * from "./expense-series.ts";
export type * from "./fixed-cost.ts";
export type * from "./follow-up.ts";
export type * from "./health-form.ts";
export type * from "./invoice.ts";
export type * from "./named-item.ts";
export type * from "./other-revenue.ts";
export type * from "./partner.ts";
export type * from "./patient.ts";
export type * from "./payer.ts";
export type * from "./payment-method.ts";
export type * from "./procedure.ts";
export type * from "./receipt.ts";
export type * from "./tooth-record.ts";
export type * from "./transfer-payment.ts";

export interface Repositories {
	clinics: ClinicRepository;
	clinicLogos: ClinicLogoRepository;
	partners: PartnerRepository;
	procedures: ProcedureRepository;
	paymentMethods: PaymentMethodRepository;
	patients: PatientRepository;
	payers: PayerRepository;
	appointments: AppointmentRepository;
	receipts: ReceiptRepository;
	otherRevenues: OtherRevenueRepository;
	invoices: InvoiceRepository;
	followUps: FollowUpRepository;
	healthForms: HealthFormRepository;
	clinicalNotes: ClinicalNoteRepository;
	toothRecords: ToothRecordRepository;
	fixedCosts: FixedCostRepository;
	chartOfAccounts: ChartOfAccountsRepository;
	expenses: ExpenseRepository;
	expenseSeries: ExpenseSeriesRepository;
	transferPayments: TransferPaymentRepository;
	/**
	 * Runs `work` atomically: everything it writes through the repositories it
	 * receives is committed together, or nothing is when it throws. Inside
	 * `work` use only those repositories, never the outer ones. A nested call
	 * joins the transaction already open.
	 *
	 * Example: `repos.transaction(async (tx) => { await tx.appointments.insert(...); })`.
	 */
	transaction<T>(work: (repos: Repositories) => Promise<T>): Promise<T>;
}
