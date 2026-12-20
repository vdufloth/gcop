import { describe, expect, it } from "vitest";
import { createDb } from "./client.ts";
import { hasPendingMigrations, runMigrations } from "./migrate.ts";

describe("hasPendingMigrations", () => {
	it("is true for a database never migrated and false once it is", () => {
		const db = createDb(":memory:");
		expect(hasPendingMigrations(db)).toBe(true);
		runMigrations(db);
		expect(hasPendingMigrations(db)).toBe(false);
	});

	it("changes nothing in the database it looks at", () => {
		const db = createDb(":memory:");
		hasPendingMigrations(db);
		const tables = db.$client.prepare("select name from sqlite_master").all();
		expect(tables).toEqual([]);
	});
});
