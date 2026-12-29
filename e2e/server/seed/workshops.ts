import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import { MAIN_USER } from "../../support/accounts.ts";
import { WORKSHOPS, type WorkshopKey } from "../../support/workshops.ts";
import {
	type SeedKit,
	seedWorkshopRegistry,
	type WorkshopRegistry,
} from "./seed-kit.ts";
import { seedAppointmentsWorkshop } from "./workshop-appointments.ts";
import { seedAppointmentsEditWorkshop } from "./workshop-appointments-edit.ts";
import { seedExpensesWorkshop } from "./workshop-expenses.ts";
import { seedFollowUpsWorkshop } from "./workshop-follow-ups.ts";
import { seedFrozenRatesWorkshop } from "./workshop-frozen-rates.ts";
import { seedHomeWorkshop } from "./workshop-home.ts";
import { seedHomonymsWorkshop } from "./workshop-homonyms.ts";
import { seedInvoicesWorkshop } from "./workshop-invoices.ts";
import { seedLogoWorkshop } from "./workshop-logo.ts";
import { seedLongListsWorkshop } from "./workshop-long-lists.ts";
import { seedLongNamesWorkshop } from "./workshop-long-names.ts";
import { seedOtherRevenueWorkshop } from "./workshop-other-revenue.ts";
import { seedPatientsWorkshop } from "./workshop-patients.ts";
import { seedReceiptsWorkshop } from "./workshop-receipts.ts";
import { seedRecurringWorkshop } from "./workshop-recurring.ts";
import { seedSettingsWorkshop } from "./workshop-settings.ts";
import { seedThemeWorkshop } from "./workshop-theme.ts";
import { seedTransfersWorkshop } from "./workshop-transfers.ts";

type WorkshopSeeder = (
	kit: SeedKit,
	context: ClinicContext,
	registry: WorkshopRegistry,
) => Promise<void>;

/** What each workshop gets beyond the common registrations: one file per area. */
const AREA_SEEDERS: Record<WorkshopKey, WorkshopSeeder> = {
	settings: seedSettingsWorkshop,
	frozenRates: seedFrozenRatesWorkshop,
	patients: seedPatientsWorkshop,
	appointments: seedAppointmentsWorkshop,
	appointmentsEdit: seedAppointmentsEditWorkshop,
	receipts: seedReceiptsWorkshop,
	otherRevenue: seedOtherRevenueWorkshop,
	invoices: seedInvoicesWorkshop,
	followUps: seedFollowUpsWorkshop,
	home: seedHomeWorkshop,
	// Everything it needs is created through the screens.
	homeReceipts: async () => {},
	// Never gets an appointment or a follow-up: other revenue is all it has.
	homeRevenue: async () => {},
	homonyms: seedHomonymsWorkshop,
	expenses: seedExpensesWorkshop,
	recurring: seedRecurringWorkshop,
	// Both need only the common registrations.
	session: async () => {},
	formErrors: async () => {},
	logo: seedLogoWorkshop,
	longLists: seedLongListsWorkshop,
	theme: seedThemeWorkshop,
	longNames: seedLongNamesWorkshop,
	transfers: seedTransfersWorkshop,
	// The prices are typed in the tests, on procedures of their own.
	prices: async () => {},
	// Two records typed and saved in the tests.
	backDialogs: async () => {},
};

/**
 * The workshop clinics: one per spec file that changes data, so the files can
 * run in parallel and the figures of "exemplo" never move. Each starts with
 * the same registrations (`seedWorkshopRegistry`) and then its area's own.
 *
 * Example: `await seedWorkshops(kit)`.
 */
export async function seedWorkshops(kit: SeedKit): Promise<void> {
	for (const key of Object.keys(WORKSHOPS) as WorkshopKey[]) {
		const context = await kit.openClinic(WORKSHOPS[key], MAIN_USER);
		const registry = await seedWorkshopRegistry(kit.repos, context);
		await AREA_SEEDERS[key](kit, context, registry);
	}
}
