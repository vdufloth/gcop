import type { Cents } from "../domain/money.ts";
import type { NamedItem, NamedItemRepository } from "./named-item.ts";

export interface Procedure extends NamedItem {
	/** What the appointment form suggests for it; null when it has no usual price. */
	defaultAmountCents: Cents | null;
}

export type ProcedureRepository = NamedItemRepository<Procedure>;
