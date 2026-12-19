/**
 * Persistence contracts, one file per aggregate. Every method takes the clinic
 * id first: there is no way to read or write business data without naming the
 * clinic.
 *
 * Adding an aggregate: create `<aggregate>.ts` here, its implementation in
 * `infra/db/repositories/<aggregate>.ts`, and add one line to `Repositories`
 * below and to `createRepositories`.
 */
import type { ClinicRepository } from "./clinic.ts";
import type { EntryRepository } from "./entry.ts";
import type { FixedCostRepository } from "./fixed-cost.ts";
import type { PartnerRepository } from "./partner.ts";
import type { PatientRepository } from "./patient.ts";
import type { PayerRepository } from "./payer.ts";
import type { PaymentMethodRepository } from "./payment-method.ts";
import type { ProcedureRepository } from "./procedure.ts";
import type { ReceiptRepository } from "./receipt.ts";

export type * from "./clinic.ts";
export type * from "./entry.ts";
export type * from "./fixed-cost.ts";
export type * from "./partner.ts";
export type * from "./patient.ts";
export type * from "./payer.ts";
export type * from "./payment-method.ts";
export type * from "./procedure.ts";
export type * from "./receipt.ts";

export interface Repositories {
	clinics: ClinicRepository;
	partners: PartnerRepository;
	procedures: ProcedureRepository;
	paymentMethods: PaymentMethodRepository;
	patients: PatientRepository;
	payers: PayerRepository;
	entries: EntryRepository;
	receipts: ReceiptRepository;
	fixedCosts: FixedCostRepository;
}
