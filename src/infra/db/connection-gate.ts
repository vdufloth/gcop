import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Readers-writer lock for the one database connection of the process.
 *
 * The connection is shared by every request, and a transaction spans several
 * `await`s. Without a gate, a query of another request could run in the middle
 * of an open transaction: it would read uncommitted data, or have its own write
 * rolled back with the transaction. So a transaction takes the gate
 * `exclusive`, and everything else takes it `shared`.
 *
 * Requests are served in arrival order, so a stream of readers cannot starve a
 * transaction.
 */
export interface ConnectionGate {
	/** Runs `work` together with other shared work, never during exclusive work. */
	shared<T>(work: () => Promise<T>): Promise<T>;
	/** Runs `work` alone. */
	exclusive<T>(work: () => Promise<T>): Promise<T>;
}

type GateMode = "shared" | "exclusive";

interface WaitingWork {
	mode: GateMode;
	start: () => void;
}

/**
 * Example: `const gate = createConnectionGate(); await gate.exclusive(async () => { ... })`.
 */
export function createConnectionGate(): ConnectionGate {
	let sharedRunning = 0;
	let exclusiveRunning = false;
	const waiting: WaitingWork[] = [];
	const insideExclusive = new AsyncLocalStorage<true>();

	const canStart = (mode: GateMode): boolean =>
		mode === "shared" ? !exclusiveRunning : !exclusiveRunning && sharedRunning === 0;

	function markStarted(mode: GateMode): void {
		if (mode === "shared") sharedRunning += 1;
		else exclusiveRunning = true;
	}

	function startWaiting(): void {
		let next = waiting[0];
		while (next && canStart(next.mode)) {
			waiting.shift();
			markStarted(next.mode);
			next.start();
			next = waiting[0];
		}
	}

	function markFinished(mode: GateMode): void {
		if (mode === "shared") sharedRunning -= 1;
		else exclusiveRunning = false;
		startWaiting();
	}

	async function enter(mode: GateMode): Promise<void> {
		// Waiting here would never end: the exclusive work would wait for itself.
		if (insideExclusive.getStore()) {
			throw new Error(
				`Database gate requested (${mode}) from inside a transaction; expected the work to use only the repositories the transaction received`,
			);
		}
		if (waiting.length === 0 && canStart(mode)) return markStarted(mode);
		await new Promise<void>((start) => waiting.push({ mode, start }));
	}

	async function run<T>(mode: GateMode, work: () => Promise<T>): Promise<T> {
		await enter(mode);
		try {
			return await work();
		} finally {
			markFinished(mode);
		}
	}

	return {
		shared: (work) => run("shared", work),
		exclusive: (work) => run("exclusive", () => insideExclusive.run(true, work)),
	};
}
