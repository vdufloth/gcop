import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import { createEntry } from "../../../src/core/use-cases/entries.ts";
import { registerReceipt } from "../../../src/core/use-cases/receipts.ts";
import type { SeededEntry } from "../../support/entry-workshop-data.ts";
import { type SeedKit, seedPatient, type WorkshopRegistry } from "./seed-kit.ts";

/*
 * Writes the entries of support/entry-workshop-data.ts into a workshop,
 * through the real use cases.
 */

type Repos = SeedKit["repos"];

function entryInput(
	entry: SeededEntry,
	registry: WorkshopRegistry,
	patients: Map<string, string>,
): Record<string, unknown> {
	const partners = { A: registry.partnerA, B: registry.partnerB };
	const procedures = { Limpeza: registry.cleaning, Restauração: registry.filling };
	const common = {
		date: entry.date,
		partnerId: entry.partner ? partners[entry.partner] : null,
		amountCents: entry.amount,
		hasInvoice: entry.invoice,
	};
	if (entry.kind === "contract") {
		return {
			kind: "contract",
			payerId: registry.payer,
			description: entry.description,
			...common,
		};
	}
	return {
		kind: "appointment",
		patientId: patients.get(entry.patient ?? ""),
		procedureId: entry.procedure ? procedures[entry.procedure] : null,
		...common,
	};
}

/**
 * Registers the patients and then the entries with their receipts.
 *
 * Example: `await seedEntries(kit.repos, context, registry, FILTER_PATIENTS, FILTER_ENTRIES)`.
 */
export async function seedEntries(
	repos: Repos,
	context: ClinicContext,
	registry: WorkshopRegistry,
	patientNames: string[],
	entries: SeededEntry[],
): Promise<void> {
	const methods = { Pix: registry.pix, Dinheiro: registry.cash };
	const patients = new Map<string, string>();
	for (const name of patientNames) {
		patients.set(name, await seedPatient(repos, context, { name }));
	}
	for (const entry of entries) {
		const { id } = await createEntry(
			repos,
			context,
			entryInput(entry, registry, patients),
		);
		for (const receipt of entry.receipts) {
			await registerReceipt(repos, context, {
				entryId: id,
				date: receipt.date,
				amountCents: receipt.amount,
				paymentMethodId: receipt.method ? methods[receipt.method] : null,
				notes: receipt.notes ?? null,
			});
		}
	}
}
