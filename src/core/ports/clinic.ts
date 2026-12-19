import type { BasisPoints } from "../domain/money.ts";

export type Role = "owner" | "admin";

export interface Clinic {
	id: string;
	slug: string;
	name: string;
	timeZone: string;
	taxRateBps: BasisPoints;
	followUpAlertDays: number;
}

export interface ClinicSettings {
	name: string;
	taxRateBps: BasisPoints;
	followUpAlertDays: number;
}

export interface ClinicMember {
	userId: string;
	name: string;
	email: string;
	role: Role;
}

/** A clinic the user can open. */
export interface UserClinic {
	slug: string;
	name: string;
}

export interface ClinicRepository {
	findBySlug(slug: string): Promise<Clinic | null>;
	/** Rejects a slug that is already taken. */
	insert(clinic: Clinic): Promise<void>;
	roleOf(clinicId: string, userId: string): Promise<Role | null>;
	/** Rejects a user who is already a member. */
	addMember(clinicId: string, userId: string, role: Role): Promise<void>;
	updateSettings(clinicId: string, settings: ClinicSettings): Promise<void>;
	/** In no particular order. */
	listMembers(clinicId: string): Promise<ClinicMember[]>;
	/** Every clinic the user is a member of, in no particular order. */
	listForUser(userId: string): Promise<UserClinic[]>;
}
