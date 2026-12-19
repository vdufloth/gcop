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

export interface ClinicRepository {
	findBySlug(slug: string): Promise<Clinic | null>;
	findById(clinicId: string): Promise<Clinic | null>;
	roleOf(clinicId: string, userId: string): Promise<Role | null>;
	updateSettings(clinicId: string, settings: ClinicSettings): Promise<void>;
	listMembers(clinicId: string): Promise<ClinicMember[]>;
}
