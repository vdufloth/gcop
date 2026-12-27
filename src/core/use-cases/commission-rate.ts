import { commissionRateToFreeze } from "../domain/appointment.ts";
import type { BasisPoints } from "../domain/money.ts";
import type { Repositories } from "../ports/index.ts";
import { DomainError } from "./context.ts";
import { linkable } from "./shared.ts";

const PARTNER = {
	missing: "Parceiro não encontrado.",
	inactive: "Esse parceiro está inativo. Escolha outro.",
};

/** A commission typed without a partner has no one to go to. */
function assertNoCommissionOverride(overrideBps: BasisPoints | null | undefined): void {
	if (overrideBps === null || overrideBps === undefined) return;
	throw new DomainError(
		"invalid",
		"Comissão informada sem parceiro. Escolha o parceiro ou apague a comissão.",
	);
}

/**
 * The commission rate to store on an appointment or on other revenue. The partner
 * must be of the clinic, and active unless `previous` already had it.
 *
 * Example: `await commissionRateFor(tx, clinicId, { partnerId, commissionRateBps:
 * undefined }, null)` → the partner's current rate.
 */
export async function commissionRateFor(
	repos: Pick<Repositories, "partners">,
	clinicId: string,
	input: { partnerId: string | null; commissionRateBps?: BasisPoints | null },
	previous: { partnerId: string | null; commissionRateBps: BasisPoints } | null,
): Promise<BasisPoints> {
	if (input.partnerId === null) {
		assertNoCommissionOverride(input.commissionRateBps);
		return 0;
	}
	const partner = linkable(
		await repos.partners.findById(clinicId, input.partnerId),
		previous?.partnerId === input.partnerId,
		PARTNER,
	);
	return commissionRateToFreeze({
		partner,
		overrideBps: input.commissionRateBps,
		previous,
	});
}
