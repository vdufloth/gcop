/**
 * A named option of a short list kept by the clinic: procedures and payment
 * methods share this shape and this contract.
 */
export interface NamedItem {
	id: string;
	name: string;
	active: boolean;
}

export interface NamedItemRepository<Item extends NamedItem = NamedItem> {
	/** Every item of the clinic, active or not, by name. */
	list(clinicId: string): Promise<Item[]>;
	findById(clinicId: string, itemId: string): Promise<Item | null>;
	/** Rejects a name the clinic already uses (case and accents ignored). */
	insert(clinicId: string, item: Item): Promise<void>;
	/** Rejects a name the clinic already uses (case and accents ignored). */
	update(
		clinicId: string,
		itemId: string,
		changes: Partial<Omit<Item, "id">>,
	): Promise<void>;
}
