import type { BasisPoints } from "../domain/money.ts";

export interface Partner {
	id: string;
	name: string;
	commissionRateBps: BasisPoints;
	active: boolean;
}

export interface PartnerRepository {
	/** Every partner of the clinic, active or not, by name. */
	list(clinicId: string): Promise<Partner[]>;
	findById(clinicId: string, partnerId: string): Promise<Partner | null>;
	insert(clinicId: string, partner: Partner): Promise<void>;
	update(
		clinicId: string,
		partnerId: string,
		changes: Partial<Omit<Partner, "id">>,
	): Promise<void>;
}
