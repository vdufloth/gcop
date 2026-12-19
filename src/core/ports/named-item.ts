/**
 * A named option of a short, ordered list kept by the clinic: procedures and
 * payment methods share this shape and this contract.
 */
export interface NamedItem {
	id: string;
	name: string;
	sortOrder: number;
	active: boolean;
}

export interface NamedItemRepository {
	/** Every item of the clinic, active or not, by sort order then name. */
	list(clinicId: string): Promise<NamedItem[]>;
	findById(clinicId: string, itemId: string): Promise<NamedItem | null>;
	/** Rejects a name the clinic already uses (case and accents ignored). */
	insert(clinicId: string, item: NamedItem): Promise<void>;
	/** Rejects a name the clinic already uses (case and accents ignored). */
	update(
		clinicId: string,
		itemId: string,
		changes: Partial<Omit<NamedItem, "id">>,
	): Promise<void>;
}
