/**
 * Database schema (SQLite dialect).
 *
 * Portability rules, so a move to PostgreSQL only means rewriting this file
 * and regenerating migrations:
 * - ids are text (UUID v7), generated in the application;
 * - calendar dates are ISO text ("YYYY-MM-DD"), months are "YYYY-MM";
 * - money is an integer number of cents, rates are integer basis points;
 * - no SQL-side functions, and defaults are set in the application; the one
 *   exception is a constant default on a NOT NULL column added to a table that
 *   already has rows (`clinics.theme`), which both databases accept;
 * - CHECK constraints use only comparisons, `and`/`or` and `is null`.
 *
 * Every business table carries `clinic_id` (multi-tenancy).
 */
import { type AnyColumn, sql } from "drizzle-orm";
import {
	blob,
	check,
	foreignKey,
	index,
	integer,
	sqliteTable,
	text,
	unique,
	uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { GUARDIAN_RELATIONSHIPS } from "../../core/domain/guardian.ts";
import type { Answers } from "../../core/domain/health-form/answers.ts";
import type { FormIdentity } from "../../core/ports/health-form.ts";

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

export const clinics = sqliteTable(
	"clinics",
	{
		id: text("id").primaryKey(),
		/** URL segment: /<slug>/... */
		slug: text("slug").notNull().unique(),
		name: text("name").notNull(),
		timeZone: text("time_zone").notNull(),
		/** Tax on invoiced revenue, copied to each appointment when it is created. */
		taxRateBps: integer("tax_rate_bps").notNull(),
		followUpAlertDays: integer("follow_up_alert_days").notNull(),
		/**
		 * One of `CLINIC_THEME_IDS` (core/domain/clinic-theme.ts), checked by the
		 * use case, not here: a theme added later needs no migration. The default
		 * is only for the clinics that existed before the column, and must stay
		 * equal to `DEFAULT_CLINIC_THEME` (a literal, not the constant: changing
		 * the constant must not silently produce a migration; new clinics get the
		 * theme from `CLINIC_DEFAULTS`).
		 */
		theme: text("theme").notNull().default("lavanda"),
		/**
		 * Day of the month after in which a partner's transfer falls due, 1 to 31
		 * (checked by the use case: a CHECK on an existing table would rebuild
		 * it). The default is for the clinics from before the column and must stay
		 * equal to `CLINIC_DEFAULTS.transferDueDay`.
		 */
		transferDueDay: integer("transfer_due_day").notNull().default(10),
		/**
		 * Whether the transfers from before the control of payments were already
		 * marked as paid (`markPastTransfersPaid`), which happens once per clinic.
		 * False only in clinics from before the column: a new one is written true.
		 */
		pastTransfersMarked: integer("past_transfers_marked", { mode: "boolean" })
			.notNull()
			.default(false),
		...timestamps,
	},
	(table) => [
		check(
			"clinics_tax_rate_check",
			sql`${table.taxRateBps} >= 0 and ${table.taxRateBps} <= 10000`,
		),
		check("clinics_follow_up_alert_check", sql`${table.followUpAlertDays} >= 0`),
	],
);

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

/**
 * The clinic's logo: at most one per clinic, so `clinic_id` is the key. The
 * image lives in the database (not in a file beside it) so the tenant scope,
 * the backup and a move to PostgreSQL (`bytea`) cover it with everything else.
 * It is small by rule: the use case refuses more than 1 MB.
 */
export const clinicLogos = sqliteTable(
	"clinic_logos",
	{
		clinicId: text("clinic_id")
			.primaryKey()
			.references(() => clinics.id, { onDelete: "cascade" }),
		/** Detected from the file's own bytes, never from what the browser said. */
		contentType: text("content_type", {
			enum: ["image/png", "image/jpeg", "image/webp"],
		}).notNull(),
		bytes: blob("bytes", { mode: "buffer" }).notNull(),
		byteSize: integer("byte_size").notNull(),
		width: integer("width").notNull(),
		height: integer("height").notNull(),
		/**
		 * The logo's public token (the column keeps its first name, "version"):
		 * 256 random bits, new on every upload, and the only way to the image
		 * from outside (`/api/logos/<token>`, served without a session so the
		 * login can show it). Never derived from the content or the slug.
		 */
		token: text("version").notNull(),
		...timestamps,
	},
	(table) => [
		check(
			"clinic_logos_size_check",
			sql`${table.byteSize} > 0 and ${table.byteSize} <= 1048576 and ${table.width} > 0 and ${table.height} > 0`,
		),
		uniqueIndex("clinic_logos_token_unique").on(table.token),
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

/** `searchKey(name)`; unique per clinic, so "Ana" and "ana" are the same name. */
const nameKey = () => text("name_key").notNull();

/** A rate in basis points: 0% to 100%. */
const rateInRange = (name: string, column: AnyColumn) =>
	check(name, sql`${column} >= 0 and ${column} <= 10000`);

/**
 * Optimistic concurrency: starts at 1 and grows by one on every edit; an
 * update names the version it read (`WHERE version = ?`).
 */
const version = () => integer("version").notNull();

const notNegative = (name: string, column: AnyColumn) =>
	check(name, sql`${column} >= 0`);

/*
 * Second barrier of multi-tenancy. Every parent table has a unique
 * (clinic_id, id), and every reference between business tables is a composite
 * foreign key (clinic_id, x_id) → parent (clinic_id, id): a row can never point
 * to a record of another clinic, whatever the application does.
 */

export const partners = sqliteTable(
	"partners",
	{
		id: text("id").primaryKey(),
		clinicId: clinicId(),
		name: text("name").notNull(),
		nameKey: nameKey(),
		commissionRateBps: integer("commission_rate_bps").notNull(),
		active: active(),
		...timestamps,
	},
	(table) => [
		unique("partners_clinic_id_key").on(table.clinicId, table.id),
		unique("partners_clinic_name_key").on(table.clinicId, table.nameKey),
		rateInRange("partners_commission_rate_check", table.commissionRateBps),
	],
);

export const procedures = sqliteTable(
	"procedures",
	{
		id: text("id").primaryKey(),
		clinicId: clinicId(),
		name: text("name").notNull(),
		nameKey: nameKey(),
		/** Not read since the lists are by name; 0 in new rows. */
		sortOrder: integer("sort_order").notNull(),
		/** The price the appointment form suggests; null when there is none. */
		defaultAmountCents: integer("default_amount_cents"),
		active: active(),
		...timestamps,
	},
	(table) => [
		unique("procedures_clinic_id_key").on(table.clinicId, table.id),
		unique("procedures_clinic_name_key").on(table.clinicId, table.nameKey),
	],
);

export const paymentMethods = sqliteTable(
	"payment_methods",
	{
		id: text("id").primaryKey(),
		clinicId: clinicId(),
		name: text("name").notNull(),
		nameKey: nameKey(),
		/** Not read since the lists are by name; 0 in new rows. */
		sortOrder: integer("sort_order").notNull(),
		active: active(),
		...timestamps,
	},
	(table) => [
		unique("payment_methods_clinic_id_key").on(table.clinicId, table.id),
		unique("payment_methods_clinic_name_key").on(table.clinicId, table.nameKey),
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
		/**
		 * Name and phone of the guardian who is the contact, copied from
		 * `patient_guardians` in the same transaction: lists and search read them.
		 */
		guardianName: text("guardian_name"),
		/**
		 * `searchKey(guardian_name)`, for the search by the guardian. Kept in sync
		 * by the repository; filled for older rows by `backfillGuardianSearchNames`.
		 */
		guardianSearchName: text("guardian_search_name"),
		guardianPhone: text("guardian_phone"),
		sex: text("sex", { enum: ["female", "male"] }),
		/** CPF and CEP: digits only. */
		cpf: text("cpf"),
		address: text("address"),
		addressNumber: text("address_number"),
		district: text("district"),
		city: text("city"),
		zipCode: text("zip_code"),
		notes: text("notes"),
		active: active(),
		version: version(),
		...timestamps,
	},
	(table) => [
		unique("patients_clinic_id_key").on(table.clinicId, table.id),
		index("patients_clinic_search_name_idx").on(table.clinicId, table.searchName),
	],
);

/**
 * Mother, father and other guardians: part of the patient's registration,
 * edited with it (`patients.version` covers both) and deleted with it. Every
 * save writes the rows anew: nothing may point to their ids.
 */
export const patientGuardians = sqliteTable(
	"patient_guardians",
	{
		id: text("id").primaryKey(),
		clinicId: clinicId(),
		patientId: text("patient_id").notNull(),
		relationship: text("relationship", { enum: GUARDIAN_RELATIONSHIPS }).notNull(),
		name: text("name"),
		profession: text("profession"),
		workplace: text("workplace"),
		cpf: text("cpf"),
		phone: text("phone"),
		email: text("email"),
		isContact: integer("is_contact", { mode: "boolean" }).notNull(),
		sortOrder: integer("sort_order").notNull(),
		...timestamps,
	},
	(table) => [
		unique("patient_guardians_clinic_id_key").on(table.clinicId, table.id),
		foreignKey({
			name: "patient_guardians_patient_fk",
			columns: [table.clinicId, table.patientId],
			foreignColumns: [patients.clinicId, patients.id],
		}).onDelete("cascade"),
		index("patient_guardians_patient_idx").on(table.clinicId, table.patientId),
	],
);

/**
 * The health forms of a patient, one per date. A draft is edited; a completed
 * form is not, except for the date its signed paper was filed.
 *
 * `answers`, `reviewed_sections` and `identity` are JSON kept as text: always
 * read and written whole, never queried inside.
 */
export const healthForms = sqliteTable(
	"health_forms",
	{
		id: text("id").primaryKey(),
		clinicId: clinicId(),
		patientId: text("patient_id").notNull(),
		date: text("date").notNull(),
		status: text("status", { enum: ["draft", "completed"] }).notNull(),
		/**
		 * The patient's id while a draft, null once completed: unique, so a
		 * patient has one draft at most (a partial index would not be portable).
		 */
		draftKey: text("draft_key"),
		questionnaireVersion: integer("questionnaire_version").notNull(),
		answers: text("answers", { mode: "json" }).$type<Answers>().notNull(),
		reviewedSections: text("reviewed_sections", { mode: "json" })
			.$type<string[]>()
			.notNull(),
		/** The registration as it was on completion; null while a draft. */
		identity: text("identity", { mode: "json" }).$type<FormIdentity>(),
		respondentName: text("respondent_name"),
		respondentRelationship: text("respondent_relationship", {
			enum: GUARDIAN_RELATIONSHIPS,
		}),
		respondentRg: text("respondent_rg"),
		respondentCpf: text("respondent_cpf"),
		/** The completed form this one started from. */
		previousFormId: text("previous_form_id"),
		/** Who filled it in. "staff" today; a guardian may, one day. */
		source: text("source", { enum: ["staff"] }).notNull(),
		/** Users, kept as plain ids: a record outlives the account. */
		createdBy: text("created_by").notNull(),
		completedBy: text("completed_by"),
		completedAt: integer("completed_at", { mode: "timestamp_ms" }),
		/** When the signed paper was filed. */
		archivedOn: text("archived_on"),
		version: version(),
		...timestamps,
	},
	(table) => [
		unique("health_forms_clinic_id_key").on(table.clinicId, table.id),
		unique("health_forms_draft_key").on(table.clinicId, table.draftKey),
		foreignKey({
			name: "health_forms_patient_fk",
			columns: [table.clinicId, table.patientId],
			foreignColumns: [patients.clinicId, patients.id],
		}).onDelete("restrict"),
		foreignKey({
			name: "health_forms_previous_fk",
			columns: [table.clinicId, table.previousFormId],
			foreignColumns: [table.clinicId, table.id],
		}).onDelete("restrict"),
		index("health_forms_patient_idx").on(table.clinicId, table.patientId, table.date),
	],
);

/** What was done and decided in each visit; a complement points to its note. */
export const clinicalNotes = sqliteTable(
	"clinical_notes",
	{
		id: text("id").primaryKey(),
		clinicId: clinicId(),
		patientId: text("patient_id").notNull(),
		/** The appointment, when there is one; unique: one note for each. */
		appointmentId: text("appointment_id"),
		complementsId: text("complements_id"),
		date: text("date").notNull(),
		/** The clinic's day it was written on; it can be changed only on that day. */
		writtenOn: text("written_on").notNull(),
		text: text("text").notNull(),
		/** A user, kept as a plain id: a record outlives the account. */
		createdBy: text("created_by").notNull(),
		/** Whoever last changed the text; null while it is as first written. */
		updatedBy: text("updated_by"),
		version: version(),
		...timestamps,
	},
	(table) => [
		unique("clinical_notes_clinic_id_key").on(table.clinicId, table.id),
		unique("clinical_notes_appointment_key").on(table.clinicId, table.appointmentId),
		foreignKey({
			name: "clinical_notes_patient_fk",
			columns: [table.clinicId, table.patientId],
			foreignColumns: [patients.clinicId, patients.id],
		}).onDelete("restrict"),
		foreignKey({
			name: "clinical_notes_appointment_fk",
			columns: [table.clinicId, table.appointmentId],
			foreignColumns: [appointments.clinicId, appointments.id],
		}).onDelete("restrict"),
		foreignKey({
			name: "clinical_notes_complements_fk",
			columns: [table.clinicId, table.complementsId],
			foreignColumns: [table.clinicId, table.id],
		}).onDelete("restrict"),
		index("clinical_notes_patient_idx").on(table.clinicId, table.patientId),
		index("clinical_notes_complements_idx").on(table.clinicId, table.complementsId),
	],
);

/** What was marked on each tooth. Records add up; a mistake is voided, never edited. */
export const toothRecords = sqliteTable(
	"tooth_records",
	{
		id: text("id").primaryKey(),
		clinicId: clinicId(),
		patientId: text("patient_id").notNull(),
		date: text("date").notNull(),
		/** FDI number: 11 to 48 permanent, 51 to 85 deciduous. */
		tooth: integer("tooth").notNull(),
		/** Comma-separated; empty for what is about the whole tooth. */
		surfaces: text("surfaces").notNull(),
		condition: text("condition").notNull(),
		kind: text("kind").notNull(),
		/** The filling of the whole mouth that wrote it. */
		batchId: text("batch_id"),
		/** A user, kept as a plain id: a record outlives the account. */
		createdBy: text("created_by").notNull(),
		voidedOn: text("voided_on"),
		voidedBy: text("voided_by"),
		/** The filling that wrote or voided it, while it can still be undone. */
		openBatchId: text("open_batch_id"),
		...timestamps,
	},
	(table) => [
		unique("tooth_records_clinic_id_key").on(table.clinicId, table.id),
		foreignKey({
			name: "tooth_records_patient_fk",
			columns: [table.clinicId, table.patientId],
			foreignColumns: [patients.clinicId, patients.id],
		}).onDelete("restrict"),
		index("tooth_records_patient_idx").on(table.clinicId, table.patientId),
	],
);

/** Who pays the clinic without being a patient (e.g. a city hall paying for hours). */
export const payers = sqliteTable(
	"payers",
	{
		id: text("id").primaryKey(),
		clinicId: clinicId(),
		name: text("name").notNull(),
		nameKey: nameKey(),
		notes: text("notes"),
		active: active(),
		...timestamps,
	},
	(table) => [
		unique("payers_clinic_id_key").on(table.clinicId, table.id),
		unique("payers_clinic_name_key").on(table.clinicId, table.nameKey),
	],
);

// ---------------------------------------------------------------------------
// Revenue
// ---------------------------------------------------------------------------

export const appointments = sqliteTable(
	"appointments",
	{
		id: text("id").primaryKey(),
		clinicId: clinicId(),
		date: text("date").notNull(),
		patientId: text("patient_id").notNull(),
		procedureId: text("procedure_id"),
		partnerId: text("partner_id"),
		amountCents: integer("amount_cents").notNull(),
		hasInvoice: integer("has_invoice", { mode: "boolean" }).notNull(),
		/** Frozen at creation. */
		taxRateBps: integer("tax_rate_bps").notNull(),
		/** Frozen at creation; 0 when there is no partner. */
		commissionRateBps: integer("commission_rate_bps").notNull(),
		materialCents: integer("material_cents").notNull(),
		notes: text("notes"),
		version: version(),
		...timestamps,
	},
	(table) => [
		unique("appointments_clinic_id_key").on(table.clinicId, table.id),
		foreignKey({
			name: "appointments_patient_fk",
			columns: [table.clinicId, table.patientId],
			foreignColumns: [patients.clinicId, patients.id],
		}).onDelete("restrict"),
		foreignKey({
			name: "appointments_procedure_fk",
			columns: [table.clinicId, table.procedureId],
			foreignColumns: [procedures.clinicId, procedures.id],
		}).onDelete("restrict"),
		foreignKey({
			name: "appointments_partner_fk",
			columns: [table.clinicId, table.partnerId],
			foreignColumns: [partners.clinicId, partners.id],
		}).onDelete("restrict"),
		// Named after the table's first name: SQLite cannot rename a check.
		notNegative("entries_amount_check", table.amountCents),
		notNegative("entries_material_check", table.materialCents),
		rateInRange("entries_tax_rate_check", table.taxRateBps),
		rateInRange("entries_commission_rate_check", table.commissionRateBps),
		index("appointments_clinic_date_idx").on(table.clinicId, table.date),
		index("appointments_patient_idx").on(table.clinicId, table.patientId),
		index("appointments_partner_idx").on(table.clinicId, table.partnerId),
	],
);

/**
 * Money received. Either a payment of an appointment (`appointment_id`) or an "outra
 * receita": money from a payer that is not of any appointment (`payer_id`), which may
 * still be expected (no `date` yet, only `expected_date`).
 */
export const receipts = sqliteTable(
	"receipts",
	{
		id: text("id").primaryKey(),
		clinicId: clinicId(),
		/** The appointment it pays; null for other revenue. */
		appointmentId: text("appointment_id"),
		/** Who pays other revenue; null for a payment of an appointment. */
		payerId: text("payer_id"),
		/** Other revenue only. */
		description: text("description"),
		/** When the money arrived; null while other revenue is still expected. */
		date: text("date"),
		/** When other revenue is or was expected. */
		expectedDate: text("expected_date"),
		amountCents: integer("amount_cents").notNull(),
		paymentMethodId: text("payment_method_id"),
		notes: text("notes"),
		/** Other revenue only: whether it should have an invoice. An appointment says it itself. */
		hasInvoice: integer("has_invoice", { mode: "boolean" }),
		/*
		 * The appointment's partner and commission when the receipt was registered.
		 * Realized figures (lists, summaries, partner report) read these, never
		 * the appointment, so editing the appointment does not rewrite past months.
		 */
		commissionRateBps: integer("commission_rate_bps").notNull(),
		partnerId: text("partner_id"),
		version: version(),
		...timestamps,
	},
	(table) => [
		unique("receipts_clinic_id_key").on(table.clinicId, table.id),
		// RESTRICT: an appointment with receipts cannot be deleted, so money never
		// vanishes with it. The use case `deleteAppointment` gives the friendly message.
		foreignKey({
			name: "receipts_appointment_fk",
			columns: [table.clinicId, table.appointmentId],
			foreignColumns: [appointments.clinicId, appointments.id],
		}).onDelete("restrict"),
		foreignKey({
			name: "receipts_payer_fk",
			columns: [table.clinicId, table.payerId],
			foreignColumns: [payers.clinicId, payers.id],
		}).onDelete("restrict"),
		foreignKey({
			name: "receipts_payment_method_fk",
			columns: [table.clinicId, table.paymentMethodId],
			foreignColumns: [paymentMethods.clinicId, paymentMethods.id],
		}).onDelete("restrict"),
		foreignKey({
			name: "receipts_partner_fk",
			columns: [table.clinicId, table.partnerId],
			foreignColumns: [partners.clinicId, partners.id],
		}).onDelete("restrict"),
		notNegative("receipts_amount_check", table.amountCents),
		rateInRange("receipts_commission_rate_check", table.commissionRateBps),
		// Of an appointment and already received, or from a payer, received or expected.
		check(
			"receipts_source_check",
			sql`(${table.appointmentId} is not null and ${table.payerId} is null and ${table.date} is not null and ${table.expectedDate} is null and ${table.description} is null and ${table.hasInvoice} is null) or (${table.appointmentId} is null and ${table.payerId} is not null and ${table.hasInvoice} is not null and (${table.date} is not null or ${table.expectedDate} is not null))`,
		),
		index("receipts_clinic_date_idx").on(table.clinicId, table.date),
		index("receipts_appointment_idx").on(table.clinicId, table.appointmentId),
		index("receipts_payer_idx").on(table.clinicId, table.payerId),
		index("receipts_partner_idx").on(table.clinicId, table.partnerId),
	],
);

/**
 * "Notas fiscais" the clinic issued, for an appointment (`appointment_id`) or for other
 * revenue (`receipt_id`). Revenue and tax are computed from them, by issue date.
 */
export const invoices = sqliteTable(
	"invoices",
	{
		id: text("id").primaryKey(),
		clinicId: clinicId(),
		appointmentId: text("appointment_id"),
		receiptId: text("receipt_id"),
		issueDate: text("issue_date").notNull(),
		amountCents: integer("amount_cents").notNull(),
		/** The clinic's rate when the invoice was registered. */
		taxRateBps: integer("tax_rate_bps").notNull(),
		number: text("number"),
		version: version(),
		...timestamps,
	},
	(table) => [
		// RESTRICT: nothing that has an invoice can be deleted under it.
		foreignKey({
			name: "invoices_appointment_fk",
			columns: [table.clinicId, table.appointmentId],
			foreignColumns: [appointments.clinicId, appointments.id],
		}).onDelete("restrict"),
		foreignKey({
			name: "invoices_receipt_fk",
			columns: [table.clinicId, table.receiptId],
			foreignColumns: [receipts.clinicId, receipts.id],
		}).onDelete("restrict"),
		notNegative("invoices_amount_check", table.amountCents),
		rateInRange("invoices_tax_rate_check", table.taxRateBps),
		check(
			"invoices_source_check",
			sql`(${table.appointmentId} is null) <> (${table.receiptId} is null)`,
		),
		index("invoices_clinic_date_idx").on(table.clinicId, table.issueDate),
		index("invoices_appointment_idx").on(table.clinicId, table.appointmentId),
		index("invoices_receipt_idx").on(table.clinicId, table.receiptId),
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
		patientId: text("patient_id").notNull(),
		/** Appointment that originated the follow-up, when known. */
		appointmentId: text("appointment_id"),
		dueDate: text("due_date"),
		status: text("status", {
			enum: ["unscheduled", "scheduled", "attended", "dropped"],
		}).notNull(),
		/**
		 * The clinic's day it got its closing status; null while open, and for the
		 * ones closed before this column existed.
		 */
		closedOn: text("closed_on"),
		notes: text("notes"),
		version: version(),
		...timestamps,
	},
	(table) => [
		foreignKey({
			name: "follow_ups_patient_fk",
			columns: [table.clinicId, table.patientId],
			foreignColumns: [patients.clinicId, patients.id],
		}).onDelete("restrict"),
		// RESTRICT, not SET NULL: with a composite key SET NULL would also clear
		// clinic_id. `deleteAppointment` asks for the follow-ups to be removed first.
		foreignKey({
			name: "follow_ups_appointment_fk",
			columns: [table.clinicId, table.appointmentId],
			foreignColumns: [appointments.clinicId, appointments.id],
		}).onDelete("restrict"),
		index("follow_ups_clinic_status_idx").on(
			table.clinicId,
			table.status,
			table.dueDate,
		),
		index("follow_ups_patient_idx").on(table.clinicId, table.patientId),
		index("follow_ups_appointment_idx").on(table.clinicId, table.appointmentId),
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
		version: version(),
		...timestamps,
	},
	(table) => [
		unique("fixed_costs_clinic_id_key").on(table.clinicId, table.id),
		check(
			"fixed_costs_default_check",
			sql`${table.defaultCents} is null or ${table.defaultCents} >= 0`,
		),
	],
);

/** Amount typed for one specific month; wins over the standard amount. */
export const fixedCostOverrides = sqliteTable(
	"fixed_cost_overrides",
	{
		id: text("id").primaryKey(),
		clinicId: clinicId(),
		fixedCostId: text("fixed_cost_id").notNull(),
		month: text("month").notNull(),
		amountCents: integer("amount_cents").notNull(),
		...timestamps,
	},
	(table) => [
		foreignKey({
			name: "fixed_cost_overrides_cost_fk",
			columns: [table.clinicId, table.fixedCostId],
			foreignColumns: [fixedCosts.clinicId, fixedCosts.id],
		}).onDelete("cascade"),
		notNegative("fixed_cost_overrides_amount_check", table.amountCents),
		uniqueIndex("fixed_cost_overrides_cost_month_idx").on(
			table.fixedCostId,
			table.month,
		),
		index("fixed_cost_overrides_clinic_month_idx").on(table.clinicId, table.month),
	],
);

// ---------------------------------------------------------------------------
// Expenses (saídas): chart of accounts, recurring expenses and the expenses
// ---------------------------------------------------------------------------

/** First level of the chart of accounts; `kind` is an `ExpenseGroupKind`. */
export const expenseGroups = sqliteTable(
	"expense_groups",
	{
		id: text("id").primaryKey(),
		clinicId: clinicId(),
		name: text("name").notNull(),
		nameKey: nameKey(),
		kind: text("kind", { enum: ["result", "cash_only"] }).notNull(),
		sortOrder: integer("sort_order").notNull(),
		active: active(),
		...timestamps,
	},
	(table) => [
		unique("expense_groups_clinic_id_key").on(table.clinicId, table.id),
		unique("expense_groups_clinic_name_key").on(table.clinicId, table.nameKey),
		check(
			"expense_groups_kind_check",
			sql`${table.kind} = 'result' or ${table.kind} = 'cash_only'`,
		),
	],
);

/** Second level: what an expense is labelled with. Names are unique per clinic. */
export const expenseCategories = sqliteTable(
	"expense_categories",
	{
		id: text("id").primaryKey(),
		clinicId: clinicId(),
		groupId: text("group_id").notNull(),
		name: text("name").notNull(),
		nameKey: nameKey(),
		active: active(),
		...timestamps,
	},
	(table) => [
		unique("expense_categories_clinic_id_key").on(table.clinicId, table.id),
		unique("expense_categories_clinic_name_key").on(table.clinicId, table.nameKey),
		foreignKey({
			name: "expense_categories_group_fk",
			columns: [table.clinicId, table.groupId],
			foreignColumns: [expenseGroups.clinicId, expenseGroups.id],
		}).onDelete("restrict"),
		index("expense_categories_group_idx").on(table.clinicId, table.groupId),
	],
);

/**
 * A recurring expense: it generates one expense per month, from `start_month`
 * to `end_month` (null: no end) and, so far, up to `generated_until`.
 */
export const expenseSeries = sqliteTable(
	"expense_series",
	{
		id: text("id").primaryKey(),
		clinicId: clinicId(),
		description: text("description").notNull(),
		categoryId: text("category_id").notNull(),
		amountCents: integer("amount_cents").notNull(),
		dueDay: integer("due_day").notNull(),
		startMonth: text("start_month").notNull(),
		endMonth: text("end_month"),
		generatedUntil: text("generated_until").notNull(),
		notes: text("notes"),
		version: version(),
		...timestamps,
	},
	(table) => [
		unique("expense_series_clinic_id_key").on(table.clinicId, table.id),
		foreignKey({
			name: "expense_series_category_fk",
			columns: [table.clinicId, table.categoryId],
			foreignColumns: [expenseCategories.clinicId, expenseCategories.id],
		}).onDelete("restrict"),
		notNegative("expense_series_amount_check", table.amountCents),
		check(
			"expense_series_due_day_check",
			sql`${table.dueDay} >= 1 and ${table.dueDay} <= 31`,
		),
		check(
			"expense_series_period_check",
			sql`${table.endMonth} is null or ${table.endMonth} >= ${table.startMonth}`,
		),
	],
);

/**
 * One expense. It counts in the Resumo in the month of `due_date` and in the
 * cash flow in the month of `paid_date` (null: not paid yet).
 */
export const expenses = sqliteTable(
	"expenses",
	{
		id: text("id").primaryKey(),
		clinicId: clinicId(),
		description: text("description").notNull(),
		categoryId: text("category_id").notNull(),
		amountCents: integer("amount_cents").notNull(),
		dueDate: text("due_date").notNull(),
		paidDate: text("paid_date"),
		seriesId: text("series_id"),
		/** The month of the series this expense is ("YYYY-MM"); set with `series_id`. */
		seriesMonth: text("series_month"),
		notes: text("notes"),
		version: version(),
		...timestamps,
	},
	(table) => [
		foreignKey({
			name: "expenses_category_fk",
			columns: [table.clinicId, table.categoryId],
			foreignColumns: [expenseCategories.clinicId, expenseCategories.id],
		}).onDelete("restrict"),
		foreignKey({
			name: "expenses_series_fk",
			columns: [table.clinicId, table.seriesId],
			foreignColumns: [expenseSeries.clinicId, expenseSeries.id],
		}).onDelete("restrict"),
		notNegative("expenses_amount_check", table.amountCents),
		check(
			"expenses_series_month_check",
			sql`(${table.seriesId} is null and ${table.seriesMonth} is null) or (${table.seriesId} is not null and ${table.seriesMonth} is not null)`,
		),
		uniqueIndex("expenses_series_month_idx").on(table.seriesId, table.seriesMonth),
		index("expenses_clinic_due_idx").on(table.clinicId, table.dueDate),
		index("expenses_clinic_paid_idx").on(table.clinicId, table.paidDate),
		index("expenses_series_idx").on(table.clinicId, table.seriesId),
	],
);

/**
 * What the clinic paid a partner for a month ("repasse pago"): one payment per
 * partner and month. The amount owed is never stored: it is always computed.
 */
export const transferPayments = sqliteTable(
	"transfer_payments",
	{
		id: text("id").primaryKey(),
		clinicId: clinicId(),
		partnerId: text("partner_id").notNull(),
		/** The month of the transfer ("YYYY-MM"), not of the payment. */
		month: text("month").notNull(),
		paidDate: text("paid_date").notNull(),
		amountCents: integer("amount_cents").notNull(),
		version: version(),
		...timestamps,
	},
	(table) => [
		foreignKey({
			name: "transfer_payments_partner_fk",
			columns: [table.clinicId, table.partnerId],
			foreignColumns: [partners.clinicId, partners.id],
		}).onDelete("restrict"),
		check("transfer_payments_amount_check", sql`${table.amountCents} > 0`),
		unique("transfer_payments_partner_month_key").on(
			table.clinicId,
			table.partnerId,
			table.month,
		),
		index("transfer_payments_clinic_month_idx").on(table.clinicId, table.month),
		index("transfer_payments_clinic_paid_idx").on(table.clinicId, table.paidDate),
	],
);
