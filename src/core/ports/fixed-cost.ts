import type { FixedCost } from "../domain/fixed-cost.ts";

export interface FixedCostRepository {
	list(clinicId: string): Promise<FixedCost[]>;
}
