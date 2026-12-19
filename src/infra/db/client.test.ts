import { describe, expect, it } from "vitest";
import { createDb, pingDb, withConnection, withTransaction } from "./client.ts";

describe("pingDb", () => {
	it("answers true for an open database and false for a closed one", async () => {
		const db = createDb(":memory:");
		expect(await pingDb(db)).toBe(true);
		db.$client.close();
		expect(await pingDb(db)).toBe(false);
	});
});

describe("createDb", () => {
	it("turns foreign keys on", () => {
		const db = createDb(":memory:");
		expect(db.$client.pragma("foreign_keys", { simple: true })).toBe(1);
	});
});

describe("withTransaction", () => {
	it("commits on success and rolls back on failure", async () => {
		const db = createDb(":memory:");
		db.$client.exec("create table probe (value integer)");
		const count = () =>
			db.$client.prepare("select count(*) as total from probe").get() as {
				total: number;
			};
		await withTransaction(db, async () => {
			db.$client.exec("insert into probe values (1)");
		});
		const failing = withTransaction(db, async () => {
			db.$client.exec("insert into probe values (2)");
			await Promise.resolve();
			throw new Error("boom");
		});
		await expect(failing).rejects.toThrow("boom");
		expect(count().total).toBe(1);
		expect(db.$client.inTransaction).toBe(false);
	});

	it("keeps other connection work out while it is open", async () => {
		const db = createDb(":memory:");
		const order: string[] = [];
		const writing = withTransaction(db, async () => {
			await new Promise((resolve) => setTimeout(resolve, 5));
			order.push("transaction end");
		});
		const reading = withConnection(db, async () => {
			order.push("read");
		});
		await Promise.all([writing, reading]);
		expect(order).toEqual(["transaction end", "read"]);
	});
});
