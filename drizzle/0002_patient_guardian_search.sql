ALTER TABLE `patients` ADD `guardian_search_name` text;
-- Rows saved before this get the normalized guardian name from `backfillGuardianSearchNames` (src/infra/db/backfills.ts), run with every migration: SQL alone cannot remove accents the way `searchKey` does.
