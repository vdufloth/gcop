import { describe, expect, it } from "vitest";
import { createConnectionGate } from "./connection-gate.ts";

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 1));

describe("createConnectionGate", () => {
	it("runs shared work together", async () => {
		const gate = createConnectionGate();
		const events: string[] = [];
		const work = (name: string) => async () => {
			events.push(`${name} start`);
			await tick();
			events.push(`${name} end`);
		};
		await Promise.all([gate.shared(work("a")), gate.shared(work("b"))]);
		expect(events).toEqual(["a start", "b start", "a end", "b end"]);
	});

	it("runs exclusive work alone, in arrival order", async () => {
		const gate = createConnectionGate();
		const events: string[] = [];
		const work = (name: string) => async () => {
			events.push(`${name} start`);
			await tick();
			events.push(`${name} end`);
		};
		await Promise.all([
			gate.shared(work("read 1")),
			gate.exclusive(work("write 1")),
			gate.shared(work("read 2")),
			gate.exclusive(work("write 2")),
		]);
		expect(events).toEqual([
			"read 1 start",
			"read 1 end",
			"write 1 start",
			"write 1 end",
			"read 2 start",
			"read 2 end",
			"write 2 start",
			"write 2 end",
		]);
	});

	it("frees the gate when the work fails", async () => {
		const gate = createConnectionGate();
		await expect(
			gate.exclusive(async () => {
				throw new Error("boom");
			}),
		).rejects.toThrow("boom");
		await expect(gate.exclusive(async () => "free")).resolves.toBe("free");
	});

	it("refuses gated work from inside exclusive work instead of hanging", async () => {
		const gate = createConnectionGate();
		await expect(
			gate.exclusive(() => gate.shared(async () => "never")),
		).rejects.toThrow("from inside a transaction");
	});
});
