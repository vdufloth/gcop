-- Invoices become records of their own. `receipts` is rebuilt; the foreign keys are off
-- around the migrations (`runMigrations`) and checked afterwards.
CREATE TABLE `invoices` (
	`id` text PRIMARY KEY NOT NULL,
	`clinic_id` text NOT NULL,
	`entry_id` text,
	`receipt_id` text,
	`issue_date` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`tax_rate_bps` integer NOT NULL,
	`number` text,
	`version` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`clinic_id`,`entry_id`) REFERENCES `entries`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`clinic_id`,`receipt_id`) REFERENCES `receipts`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "invoices_amount_check" CHECK("invoices"."amount_cents" >= 0),
	CONSTRAINT "invoices_tax_rate_check" CHECK("invoices"."tax_rate_bps" >= 0 and "invoices"."tax_rate_bps" <= 10000),
	CONSTRAINT "invoices_source_check" CHECK(("invoices"."entry_id" is null) <> ("invoices"."receipt_id" is null))
);
--> statement-breakpoint
CREATE INDEX `invoices_clinic_date_idx` ON `invoices` (`clinic_id`,`issue_date`);--> statement-breakpoint
CREATE INDEX `invoices_entry_idx` ON `invoices` (`clinic_id`,`entry_id`);--> statement-breakpoint
CREATE INDEX `invoices_receipt_idx` ON `invoices` (`clinic_id`,`receipt_id`);--> statement-breakpoint
-- What was received with an invoice was taxed on that day: one invoice for each of those
-- receipts, with the same date, amount and rate, keeps every past tax and profit as it was.
INSERT INTO `invoices`("id", "clinic_id", "entry_id", "receipt_id", "issue_date", "amount_cents", "tax_rate_bps", "number", "version", "created_at", "updated_at")
SELECT "id", "clinic_id", "entry_id", CASE WHEN "entry_id" IS NULL THEN "id" END, "date", "amount_cents", "tax_rate_bps", NULL, 1, "created_at", "updated_at"
FROM `receipts`
WHERE "has_invoice" = 1 AND "date" IS NOT NULL;
--> statement-breakpoint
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
	`has_invoice` integer,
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
	CONSTRAINT "receipts_commission_rate_check" CHECK("__new_receipts"."commission_rate_bps" >= 0 and "__new_receipts"."commission_rate_bps" <= 10000),
	CONSTRAINT "receipts_source_check" CHECK(("__new_receipts"."entry_id" is not null and "__new_receipts"."payer_id" is null and "__new_receipts"."date" is not null and "__new_receipts"."expected_date" is null and "__new_receipts"."description" is null and "__new_receipts"."has_invoice" is null) or ("__new_receipts"."entry_id" is null and "__new_receipts"."payer_id" is not null and "__new_receipts"."has_invoice" is not null and ("__new_receipts"."date" is not null or "__new_receipts"."expected_date" is not null)))
);
--> statement-breakpoint
INSERT INTO `__new_receipts`("id", "clinic_id", "entry_id", "payer_id", "description", "date", "expected_date", "amount_cents", "payment_method_id", "notes", "has_invoice", "commission_rate_bps", "partner_id", "version", "created_at", "updated_at") SELECT "id", "clinic_id", "entry_id", "payer_id", "description", "date", "expected_date", "amount_cents", "payment_method_id", "notes", CASE WHEN "entry_id" IS NULL THEN "has_invoice" END, "commission_rate_bps", "partner_id", "version", "created_at", "updated_at" FROM `receipts`;--> statement-breakpoint
DROP TABLE `receipts`;--> statement-breakpoint
ALTER TABLE `__new_receipts` RENAME TO `receipts`;--> statement-breakpoint
CREATE INDEX `receipts_clinic_date_idx` ON `receipts` (`clinic_id`,`date`);--> statement-breakpoint
CREATE INDEX `receipts_entry_idx` ON `receipts` (`clinic_id`,`entry_id`);--> statement-breakpoint
CREATE INDEX `receipts_payer_idx` ON `receipts` (`clinic_id`,`payer_id`);--> statement-breakpoint
CREATE INDEX `receipts_partner_idx` ON `receipts` (`clinic_id`,`partner_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `receipts_clinic_id_key` ON `receipts` (`clinic_id`,`id`);