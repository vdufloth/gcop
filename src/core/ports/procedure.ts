export interface Procedure {
	id: string;
	name: string;
	sortOrder: number;
	active: boolean;
}

export interface ProcedureRepository {
	/** Every procedure of the clinic, active or not, by sort order then name. */
	list(clinicId: string): Promise<Procedure[]>;
	findById(clinicId: string, procedureId: string): Promise<Procedure | null>;
	insert(clinicId: string, procedure: Procedure): Promise<void>;
	update(
		clinicId: string,
		procedureId: string,
		changes: Partial<Omit<Procedure, "id">>,
	): Promise<void>;
}
