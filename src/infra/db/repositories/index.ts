import type { Repositories } from "../../../core/ports/index.ts";
import type { Db } from "../client.ts";
import { createClinicRepository } from "./clinic.ts";
import { createEntryRepository } from "./entry.ts";
import { createFixedCostRepository } from "./fixed-cost.ts";
import { createPartnerRepository } from "./partner.ts";
import { createPatientRepository } from "./patient.ts";
import { createPayerRepository } from "./payer.ts";
import { createPaymentMethodRepository } from "./payment-method.ts";
import { createProcedureRepository } from "./procedure.ts";
import { createReceiptRepository } from "./receipt.ts";

/** Drizzle implementation of the persistence ports, one file per aggregate. */
export function createRepositories(db: Db): Repositories {
	return {
		clinics: createClinicRepository(db),
		partners: createPartnerRepository(db),
		procedures: createProcedureRepository(db),
		paymentMethods: createPaymentMethodRepository(db),
		patients: createPatientRepository(db),
		payers: createPayerRepository(db),
		entries: createEntryRepository(db),
		receipts: createReceiptRepository(db),
		fixedCosts: createFixedCostRepository(db),
	};
}
