export interface Payer {
	id: string;
	name: string;
	notes: string | null;
	active: boolean;
}

export interface PayerRepository {
	/** Every payer of the clinic, active or not, by name. */
	list(clinicId: string): Promise<Payer[]>;
	findById(clinicId: string, payerId: string): Promise<Payer | null>;
	insert(clinicId: string, payer: Payer): Promise<void>;
	update(
		clinicId: string,
		payerId: string,
		changes: Partial<Omit<Payer, "id">>,
	): Promise<void>;
}
