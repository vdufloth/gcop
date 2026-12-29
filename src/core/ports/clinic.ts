import type { ClinicTheme } from "../domain/clinic-theme.ts";
import type { BasisPoints } from "../domain/money.ts";

export type Role = "owner" | "admin";

export interface Clinic {
	id: string;
	slug: string;
	name: string;
	timeZone: string;
	taxRateBps: BasisPoints;
	followUpAlertDays: number;
	/** The look of the clinic's screens and of its login (`core/domain/clinic-theme.ts`). */
	theme: ClinicTheme;
	/** Day of the month after in which a partner's transfer falls due (1 to 31). */
	transferDueDay: number;
}

export interface ClinicSettings {
	name: string;
	taxRateBps: BasisPoints;
	followUpAlertDays: number;
	theme: ClinicTheme;
	transferDueDay: number;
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
	/** Every clinic, in no particular order (data migrations). */
	listAll(): Promise<Clinic[]>;
	/**
	 * Rejects a slug that is already taken. A new clinic controls its transfers
	 * from the start: it has no past ones to mark (`arePastTransfersMarked`).
	 */
	insert(clinic: Clinic): Promise<void>;
	roleOf(clinicId: string, userId: string): Promise<Role | null>;
	/** Rejects a user who is already a member. */
	addMember(clinicId: string, userId: string, role: Role): Promise<void>;
	updateSettings(clinicId: string, settings: ClinicSettings): Promise<void>;
	/**
	 * Whether the transfers from before the control of payments were already
	 * marked as paid in this clinic. Once true, it stays true.
	 */
	arePastTransfersMarked(clinicId: string): Promise<boolean>;
	setPastTransfersMarked(clinicId: string): Promise<void>;
	/** In no particular order. */
	listMembers(clinicId: string): Promise<ClinicMember[]>;
	/** Every clinic the user is a member of, in no particular order. */
	listForUser(userId: string): Promise<UserClinic[]>;
}
