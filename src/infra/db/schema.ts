/**
 * Database schema (SQLite dialect).
 *
 * Portability rules, so a move to PostgreSQL only means rewriting this file
 * and regenerating migrations:
 * - ids are text (UUID v7), generated in the application;
 * - calendar dates are ISO text ("YYYY-MM-DD"), months are "YYYY-MM";
 * - money is an integer number of cents, rates are integer basis points;
 * - no SQL-side defaults or functions; defaults are set in the application.
 *
 * Every business table carries `clinic_id` (multi-tenancy).
 */
import {
	index,
	integer,
	sqliteTable,
	text,
	uniqueIndex,
} from "drizzle-orm/sqlite-core";

const now = () => new Date();

const timestamps = {
	createdAt: integer("created_at", { mode: "timestamp_ms" }).$defaultFn(now).notNull(),
	updatedAt: integer("updated_at", { mode: "timestamp_ms" })
		.$defaultFn(now)
		.$onUpdate(now)
		.notNull(),
};

// ---------------------------------------------------------------------------
// Authentication (better-auth). Column names follow what the library expects.
// ---------------------------------------------------------------------------

export const user = sqliteTable("user", {
	id: text("id").primaryKey(),
	name: text("name").notNull(),
	email: text("email").notNull().unique(),
	emailVerified: integer("email_verified", { mode: "boolean" })
		.$defaultFn(() => false)
		.notNull(),
	image: text("image"),
	...timestamps,
});

export const session = sqliteTable(
	"session",
	{
		id: text("id").primaryKey(),
		expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
		token: text("token").notNull().unique(),
		ipAddress: text("ip_address"),
		userAgent: text("user_agent"),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		...timestamps,
	},
	(table) => [index("session_user_id_idx").on(table.userId)],
);

export const account = sqliteTable(
	"account",
	{
		id: text("id").primaryKey(),
		accountId: text("account_id").notNull(),
		providerId: text("provider_id").notNull(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		accessToken: text("access_token"),
		refreshToken: text("refresh_token"),
		idToken: text("id_token"),
		accessTokenExpiresAt: integer("access_token_expires_at", {
			mode: "timestamp_ms",
		}),
		refreshTokenExpiresAt: integer("refresh_token_expires_at", {
			mode: "timestamp_ms",
		}),
		scope: text("scope"),
		password: text("password"),
		...timestamps,
	},
	(table) => [index("account_user_id_idx").on(table.userId)],
);

export const verification = sqliteTable(
	"verification",
	{
		id: text("id").primaryKey(),
		identifier: text("identifier").notNull(),
		value: text("value").notNull(),
		expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
		...timestamps,
	},
	(table) => [index("verification_identifier_idx").on(table.identifier)],
);

// ---------------------------------------------------------------------------
// Clinics and access
// ---------------------------------------------------------------------------

export const clinics = sqliteTable("clinics", {
	id: text("id").primaryKey(),
	/** URL segment: /<slug>/... */
	slug: text("slug").notNull().unique(),
	name: text("name").notNull(),
	timeZone: text("time_zone").notNull(),
	/** Tax on invoiced revenue, copied to each entry when it is created. */
	taxRateBps: integer("tax_rate_bps").notNull(),
	followUpAlertDays: integer("follow_up_alert_days").notNull(),
	...timestamps,
});

export const memberships = sqliteTable(
	"memberships",
	{
		id: text("id").primaryKey(),
		clinicId: text("clinic_id")
			.notNull()
			.references(() => clinics.id, { onDelete: "cascade" }),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		role: text("role", { enum: ["owner", "admin"] }).notNull(),
		...timestamps,
	},
	(table) => [
		uniqueIndex("memberships_clinic_user_idx").on(table.clinicId, table.userId),
		index("memberships_user_idx").on(table.userId),
	],
);

// ---------------------------------------------------------------------------
// Settings lists
// ---------------------------------------------------------------------------

const clinicId = () =>
	text("clinic_id")
		.notNull()
		.references(() => clinics.id, { onDelete: "cascade" });

const active = () => integer("active", { mode: "boolean" }).notNull();

export const partners = sqliteTable(
	"partners",
	{
		id: text("id").primaryKey(),
		clinicId: clinicId(),
		name: text("name").notNull(),
		commissionRateBps: integer("commission_rate_bps").notNull(),
		active: active(),
		...timestamps,
	},
	(table) => [uniqueIndex("partners_clinic_name_idx").on(table.clinicId, table.name)],
);

export const procedures = sqliteTable(
	"procedures",
	{
		id: text("id").primaryKey(),
		clinicId: clinicId(),
		name: text("name").notNull(),
		sortOrder: integer("sort_order").notNull(),
		active: active(),
		...timestamps,
	},
	(table) => [uniqueIndex("procedures_clinic_name_idx").on(table.clinicId, table.name)],
);

export const paymentMethods = sqliteTable(
	"payment_methods",
	{
		id: text("id").primaryKey(),
		clinicId: clinicId(),
		name: text("name").notNull(),
		sortOrder: integer("sort_order").notNull(),
		active: active(),
		...timestamps,
	},
	(table) => [
		uniqueIndex("payment_methods_clinic_name_idx").on(table.clinicId, table.name),
	],
);

// ---------------------------------------------------------------------------
// People and payers
// ---------------------------------------------------------------------------

export const patients = sqliteTable(
	"patients",
	{
		id: text("id").primaryKey(),
		clinicId: clinicId(),
		name: text("name").notNull(),
		/** `searchKey(name)`: lowercase, no accents. Kept in sync by the repository. */
		searchName: text("search_name").notNull(),
		birthDate: text("birth_date"),
		guardianName: text("guardian_name"),
		guardianPhone: text("guardian_phone"),
		notes: text("notes"),
		active: active(),
		...timestamps,
	},
	(table) => [
		index("patients_clinic_name_idx").on(table.clinicId, table.name),
		index("patients_clinic_search_name_idx").on(table.clinicId, table.searchName),
	],
);

/** Organizations billed by contract (e.g. a city hall paying for hours). */
export const payers = sqliteTable(
	"payers",
	{
		id: text("id").primaryKey(),
		clinicId: clinicId(),
		name: text("name").notNull(),
		notes: text("notes"),
		active: active(),
		...timestamps,
	},
	(table) => [uniqueIndex("payers_clinic_name_idx").on(table.clinicId, table.name)],
);

// ---------------------------------------------------------------------------
// Revenue
// ---------------------------------------------------------------------------

export const entries = sqliteTable(
	"entries",
	{
		id: text("id").primaryKey(),
		clinicId: clinicId(),
		kind: text("kind", { enum: ["appointment", "contract"] }).notNull(),
		date: text("date").notNull(),
		/** Set for appointments. */
		patientId: text("patient_id").references(() => patients.id, {
			onDelete: "restrict",
		}),
		/** Set for contracts / other revenue. */
		payerId: text("payer_id").references(() => payers.id, {
			onDelete: "restrict",
		}),
		procedureId: text("procedure_id").references(() => procedures.id, {
			onDelete: "restrict",
		}),
		description: text("description"),
		/** Contracted time, in minutes (contracts only). */
		durationMinutes: integer("duration_minutes"),
		partnerId: text("partner_id").references(() => partners.id, {
			onDelete: "restrict",
		}),
		amountCents: integer("amount_cents").notNull(),
		hasInvoice: integer("has_invoice", { mode: "boolean" }).notNull(),
		/** Frozen at creation. */
		taxRateBps: integer("tax_rate_bps").notNull(),
		/** Frozen at creation; 0 when there is no partner. */
		commissionRateBps: integer("commission_rate_bps").notNull(),
		materialCents: integer("material_cents").notNull(),
		notes: text("notes"),
		...timestamps,
	},
	(table) => [
		index("entries_clinic_date_idx").on(table.clinicId, table.date),
		index("entries_patient_idx").on(table.patientId),
		index("entries_payer_idx").on(table.payerId),
		index("entries_partner_idx").on(table.partnerId),
	],
);

export const receipts = sqliteTable(
	"receipts",
	{
		id: text("id").primaryKey(),
		clinicId: clinicId(),
		entryId: text("entry_id")
			.notNull()
			.references(() => entries.id, { onDelete: "cascade" }),
		date: text("date").notNull(),
		amountCents: integer("amount_cents").notNull(),
		paymentMethodId: text("payment_method_id").references(() => paymentMethods.id, {
			onDelete: "restrict",
		}),
		notes: text("notes"),
		...timestamps,
	},
	(table) => [
		index("receipts_clinic_date_idx").on(table.clinicId, table.date),
		index("receipts_entry_idx").on(table.entryId),
	],
);

// ---------------------------------------------------------------------------
// Follow-ups
// ---------------------------------------------------------------------------

export const followUps = sqliteTable(
	"follow_ups",
	{
		id: text("id").primaryKey(),
		clinicId: clinicId(),
		patientId: text("patient_id")
			.notNull()
			.references(() => patients.id, { onDelete: "cascade" }),
		/** Appointment that originated the follow-up, when known. */
		entryId: text("entry_id").references(() => entries.id, {
			onDelete: "set null",
		}),
		dueDate: text("due_date"),
		status: text("status", {
			enum: ["unscheduled", "scheduled", "attended", "dropped"],
		}).notNull(),
		notes: text("notes"),
		...timestamps,
	},
	(table) => [
		index("follow_ups_clinic_status_idx").on(
			table.clinicId,
			table.status,
			table.dueDate,
		),
		index("follow_ups_patient_idx").on(table.patientId),
	],
);

// ---------------------------------------------------------------------------
// Fixed costs
// ---------------------------------------------------------------------------

export const fixedCosts = sqliteTable(
	"fixed_costs",
	{
		id: text("id").primaryKey(),
		clinicId: clinicId(),
		description: text("description").notNull(),
		category: text("category"),
		/** Standard monthly amount; null when it varies every month. */
		defaultCents: integer("default_cents"),
		/** Months ("YYYY-MM", inclusive) in which the standard amount applies. */
		activeFrom: text("active_from"),
		activeUntil: text("active_until"),
		...timestamps,
	},
	(table) => [index("fixed_costs_clinic_idx").on(table.clinicId)],
);

/** Amount typed for one specific month; wins over the standard amount. */
export const fixedCostOverrides = sqliteTable(
	"fixed_cost_overrides",
	{
		id: text("id").primaryKey(),
		clinicId: clinicId(),
		fixedCostId: text("fixed_cost_id")
			.notNull()
			.references(() => fixedCosts.id, { onDelete: "cascade" }),
		month: text("month").notNull(),
		amountCents: integer("amount_cents").notNull(),
		...timestamps,
	},
	(table) => [
		uniqueIndex("fixed_cost_overrides_cost_month_idx").on(
			table.fixedCostId,
			table.month,
		),
		index("fixed_cost_overrides_clinic_month_idx").on(table.clinicId, table.month),
	],
);
