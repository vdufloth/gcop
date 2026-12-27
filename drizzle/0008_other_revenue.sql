-- Contracts leave `entries` and become receipts of their own ("outras receitas").
-- Both tables are rebuilt: `runMigrations` turns the foreign keys off around the
-- migrations and checks them afterwards (a PRAGMA here, in a transaction, does nothing).
CREATE TABLE `__new_receipts` (
	`id` text PRIMARY KEY NOT NULL,
	`clinic_id` text NOT NULL,
	`entry_id` text,
	`payer_id` text,
	`description` text,
	`date` text,
	`expected_date` text,
	`amount_cents` integer NOT NULL,
	`payment_method_id` text,
	`notes` text,
	`has_invoice` integer NOT NULL,
	`tax_rate_bps` integer NOT NULL,
	`commission_rate_bps` integer NOT NULL,
	`partner_id` text,
	`version` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`clinic_id`,`entry_id`) REFERENCES `entries`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`clinic_id`,`payer_id`) REFERENCES `payers`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`clinic_id`,`payment_method_id`) REFERENCES `payment_methods`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`clinic_id`,`partner_id`) REFERENCES `partners`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "receipts_amount_check" CHECK("__new_receipts"."amount_cents" >= 0),
	CONSTRAINT "receipts_tax_rate_check" CHECK("__new_receipts"."tax_rate_bps" >= 0 and "__new_receipts"."tax_rate_bps" <= 10000),
	CONSTRAINT "receipts_commission_rate_check" CHECK("__new_receipts"."commission_rate_bps" >= 0 and "__new_receipts"."commission_rate_bps" <= 10000),
	CONSTRAINT "receipts_source_check" CHECK(("__new_receipts"."entry_id" is not null and "__new_receipts"."payer_id" is null and "__new_receipts"."date" is not null and "__new_receipts"."expected_date" is null and "__new_receipts"."description" is null) or ("__new_receipts"."entry_id" is null and "__new_receipts"."payer_id" is not null and ("__new_receipts"."date" is not null or "__new_receipts"."expected_date" is not null)))
);
--> statement-breakpoint
-- Payments of appointments, as they are.
INSERT INTO `__new_receipts`("id", "clinic_id", "entry_id", "payer_id", "description", "date", "expected_date", "amount_cents", "payment_method_id", "notes", "has_invoice", "tax_rate_bps", "commission_rate_bps", "partner_id", "version", "created_at", "updated_at")
SELECT r."id", r."clinic_id", r."entry_id", NULL, NULL, r."date", NULL, r."amount_cents", r."payment_method_id", r."notes", r."has_invoice", r."tax_rate_bps", r."commission_rate_bps", r."partner_id", r."version", r."created_at", r."updated_at"
FROM `receipts` r
JOIN `entries` e ON e."id" = r."entry_id" AND e."clinic_id" = r."clinic_id"
WHERE e."kind" = 'appointment';
--> statement-breakpoint
-- Payments of contracts become other revenue: same id, date, amount and frozen terms.
INSERT INTO `__new_receipts`("id", "clinic_id", "entry_id", "payer_id", "description", "date", "expected_date", "amount_cents", "payment_method_id", "notes", "has_invoice", "tax_rate_bps", "commission_rate_bps", "partner_id", "version", "created_at", "updated_at")
SELECT r."id", r."clinic_id", NULL, e."payer_id", CASE WHEN e."duration_minutes" IS NULL THEN coalesce(nullif(trim(e."description"), '') || ' · ' || p."name", nullif(trim(e."description"), ''), p."name") WHEN coalesce(nullif(trim(e."description"), '') || ' · ' || p."name", nullif(trim(e."description"), ''), p."name") IS NULL THEN replace(rtrim(rtrim(printf('%.2f', e."duration_minutes" / 60.0), '0'), '.'), '.', ',') || ' h' ELSE coalesce(nullif(trim(e."description"), '') || ' · ' || p."name", nullif(trim(e."description"), ''), p."name") || ' · ' || replace(rtrim(rtrim(printf('%.2f', e."duration_minutes" / 60.0), '0'), '.'), '.', ',') || ' h' END, r."date", e."date", r."amount_cents", r."payment_method_id", CASE WHEN r."notes" IS NULL THEN e."notes" WHEN e."notes" IS NULL THEN r."notes" ELSE r."notes" || char(10) || e."notes" END, r."has_invoice", r."tax_rate_bps", r."commission_rate_bps", r."partner_id", r."version", r."created_at", r."updated_at"
FROM `receipts` r
JOIN `entries` e ON e."id" = r."entry_id" AND e."clinic_id" = r."clinic_id"
LEFT JOIN `procedures` p ON p."id" = e."procedure_id" AND p."clinic_id" = e."clinic_id"
WHERE e."kind" = 'contract';
--> statement-breakpoint
-- What a contract still had to receive becomes other revenue still expected, under the contract's id.
INSERT INTO `__new_receipts`("id", "clinic_id", "entry_id", "payer_id", "description", "date", "expected_date", "amount_cents", "payment_method_id", "notes", "has_invoice", "tax_rate_bps", "commission_rate_bps", "partner_id", "version", "created_at", "updated_at")
SELECT e."id", e."clinic_id", NULL, e."payer_id", CASE WHEN e."duration_minutes" IS NULL THEN coalesce(nullif(trim(e."description"), '') || ' · ' || p."name", nullif(trim(e."description"), ''), p."name") WHEN coalesce(nullif(trim(e."description"), '') || ' · ' || p."name", nullif(trim(e."description"), ''), p."name") IS NULL THEN replace(rtrim(rtrim(printf('%.2f', e."duration_minutes" / 60.0), '0'), '.'), '.', ',') || ' h' ELSE coalesce(nullif(trim(e."description"), '') || ' · ' || p."name", nullif(trim(e."description"), ''), p."name") || ' · ' || replace(rtrim(rtrim(printf('%.2f', e."duration_minutes" / 60.0), '0'), '.'), '.', ',') || ' h' END, NULL, e."date", e."amount_cents" - coalesce(paid."total", 0), NULL, e."notes", e."has_invoice", e."tax_rate_bps", e."commission_rate_bps", e."partner_id", 1, e."created_at", e."updated_at"
FROM `entries` e
LEFT JOIN (SELECT "clinic_id", "entry_id", sum("amount_cents") AS "total" FROM `receipts` GROUP BY "clinic_id", "entry_id") paid ON paid."entry_id" = e."id" AND paid."clinic_id" = e."clinic_id"
LEFT JOIN `procedures` p ON p."id" = e."procedure_id" AND p."clinic_id" = e."clinic_id"
WHERE e."kind" = 'contract' AND e."amount_cents" > coalesce(paid."total", 0);
--> statement-breakpoint
CREATE TABLE `__new_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`clinic_id` text NOT NULL,
	`date` text NOT NULL,
	`patient_id` text NOT NULL,
	`procedure_id` text,
	`partner_id` text,
	`amount_cents` integer NOT NULL,
	`has_invoice` integer NOT NULL,
	`tax_rate_bps` integer NOT NULL,
	`commission_rate_bps` integer NOT NULL,
	`material_cents` integer NOT NULL,
	`notes` text,
	`version` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`clinic_id`,`patient_id`) REFERENCES `patients`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`clinic_id`,`procedure_id`) REFERENCES `procedures`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`clinic_id`,`partner_id`) REFERENCES `partners`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "entries_amount_check" CHECK("__new_entries"."amount_cents" >= 0),
	CONSTRAINT "entries_material_check" CHECK("__new_entries"."material_cents" >= 0),
	CONSTRAINT "entries_tax_rate_check" CHECK("__new_entries"."tax_rate_bps" >= 0 and "__new_entries"."tax_rate_bps" <= 10000),
	CONSTRAINT "entries_commission_rate_check" CHECK("__new_entries"."commission_rate_bps" >= 0 and "__new_entries"."commission_rate_bps" <= 10000)
);
--> statement-breakpoint
INSERT INTO `__new_entries`("id", "clinic_id", "date", "patient_id", "procedure_id", "partner_id", "amount_cents", "has_invoice", "tax_rate_bps", "commission_rate_bps", "material_cents", "notes", "version", "created_at", "updated_at") SELECT "id", "clinic_id", "date", "patient_id", "procedure_id", "partner_id", "amount_cents", "has_invoice", "tax_rate_bps", "commission_rate_bps", "material_cents", "notes", "version", "created_at", "updated_at" FROM `entries` WHERE "kind" = 'appointment';
--> statement-breakpoint
DROP TABLE `entries`;
--> statement-breakpoint
ALTER TABLE `__new_entries` RENAME TO `entries`;
--> statement-breakpoint
DROP TABLE `receipts`;
--> statement-breakpoint
ALTER TABLE `__new_receipts` RENAME TO `receipts`;
--> statement-breakpoint
CREATE INDEX `entries_clinic_date_idx` ON `entries` (`clinic_id`,`date`);
--> statement-breakpoint
CREATE INDEX `entries_patient_idx` ON `entries` (`clinic_id`,`patient_id`);
--> statement-breakpoint
CREATE INDEX `entries_partner_idx` ON `entries` (`clinic_id`,`partner_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `entries_clinic_id_key` ON `entries` (`clinic_id`,`id`);
--> statement-breakpoint
CREATE INDEX `receipts_clinic_date_idx` ON `receipts` (`clinic_id`,`date`);
--> statement-breakpoint
CREATE INDEX `receipts_entry_idx` ON `receipts` (`clinic_id`,`entry_id`);
--> statement-breakpoint
CREATE INDEX `receipts_payer_idx` ON `receipts` (`clinic_id`,`payer_id`);
--> statement-breakpoint
CREATE INDEX `receipts_partner_idx` ON `receipts` (`clinic_id`,`partner_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `receipts_clinic_id_key` ON `receipts` (`clinic_id`,`id`);
