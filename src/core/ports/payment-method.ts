export interface PaymentMethod {
	id: string;
	name: string;
	sortOrder: number;
	active: boolean;
}

export interface PaymentMethodRepository {
	/** Every payment method of the clinic, active or not, by sort order then name. */
	list(clinicId: string): Promise<PaymentMethod[]>;
	findById(clinicId: string, paymentMethodId: string): Promise<PaymentMethod | null>;
	insert(clinicId: string, paymentMethod: PaymentMethod): Promise<void>;
	update(
		clinicId: string,
		paymentMethodId: string,
		changes: Partial<Omit<PaymentMethod, "id">>,
	): Promise<void>;
}
