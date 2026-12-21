CREATE TABLE `expense_categories` (
	`id` text PRIMARY KEY NOT NULL,
	`clinic_id` text NOT NULL,
	`group_id` text NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`active` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`clinic_id`,`group_id`) REFERENCES `expense_groups`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `expense_categories_group_idx` ON `expense_categories` (`clinic_id`,`group_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `expense_categories_clinic_id_key` ON `expense_categories` (`clinic_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `expense_categories_clinic_name_key` ON `expense_categories` (`clinic_id`,`name_key`);--> statement-breakpoint
CREATE TABLE `expense_groups` (
	`id` text PRIMARY KEY NOT NULL,
	`clinic_id` text NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`kind` text NOT NULL,
	`sort_order` integer NOT NULL,
	`active` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "expense_groups_kind_check" CHECK("expense_groups"."kind" = 'result' or "expense_groups"."kind" = 'cash_only')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `expense_groups_clinic_id_key` ON `expense_groups` (`clinic_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `expense_groups_clinic_name_key` ON `expense_groups` (`clinic_id`,`name_key`);--> statement-breakpoint
CREATE TABLE `expense_series` (
	`id` text PRIMARY KEY NOT NULL,
	`clinic_id` text NOT NULL,
	`description` text NOT NULL,
	`category_id` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`due_day` integer NOT NULL,
	`start_month` text NOT NULL,
	`end_month` text,
	`generated_until` text NOT NULL,
	`notes` text,
	`version` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`clinic_id`,`category_id`) REFERENCES `expense_categories`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "expense_series_amount_check" CHECK("expense_series"."amount_cents" >= 0),
	CONSTRAINT "expense_series_due_day_check" CHECK("expense_series"."due_day" >= 1 and "expense_series"."due_day" <= 31),
	CONSTRAINT "expense_series_period_check" CHECK("expense_series"."end_month" is null or "expense_series"."end_month" >= "expense_series"."start_month")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `expense_series_clinic_id_key` ON `expense_series` (`clinic_id`,`id`);--> statement-breakpoint
CREATE TABLE `expenses` (
	`id` text PRIMARY KEY NOT NULL,
	`clinic_id` text NOT NULL,
	`description` text NOT NULL,
	`category_id` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`due_date` text NOT NULL,
	`paid_date` text,
	`series_id` text,
	`series_month` text,
	`notes` text,
	`version` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`clinic_id`,`category_id`) REFERENCES `expense_categories`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`clinic_id`,`series_id`) REFERENCES `expense_series`(`clinic_id`,`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "expenses_amount_check" CHECK("expenses"."amount_cents" >= 0),
	CONSTRAINT "expenses_series_month_check" CHECK(("expenses"."series_id" is null and "expenses"."series_month" is null) or ("expenses"."series_id" is not null and "expenses"."series_month" is not null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `expenses_series_month_idx` ON `expenses` (`series_id`,`series_month`);--> statement-breakpoint
CREATE INDEX `expenses_clinic_due_idx` ON `expenses` (`clinic_id`,`due_date`);--> statement-breakpoint
CREATE INDEX `expenses_clinic_paid_idx` ON `expenses` (`clinic_id`,`paid_date`);--> statement-breakpoint
CREATE INDEX `expenses_series_idx` ON `expenses` (`clinic_id`,`series_id`);