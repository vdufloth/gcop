import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CURRENT_QUESTIONNAIRE } from "../../../../../../core/domain/health-form/questionnaire.ts";
import { SAVE_TIMEOUT_MS } from "../../../../../../lib/in-time.ts";
import {
	SESSION_ENDED,
	SignInDeclinedError,
} from "../../../../../../lib/session-gate.ts";
import {
	createDraftSaver,
	type DraftFields,
	type DraftSaver,
	SAVE_DELAY_MS,
	type SaveState,
} from "./-draft-saver.ts";

const CONFLICT = { ok: false, code: "conflict", message: "Alterado" } as const;
const never = () => new Promise<never>(() => {});

function draft(reason: string): DraftFields {
	return {
		date: "2027-03-15",
		answers: { reason },
		reviewedSections: [],
		respondent: { name: "", relationship: "", rg: "", cpf: "" },
	};
}

/** A draft on the server, whose answers can be made to fail on the way back. */
class FakeServer {
	version = 1;
	fields = draft("");
	/** One entry per save to come: what happens to it. Without one, it works. */
	readonly plan: ("lost" | "down" | "hangs" | "declined")[] = [];
	readonly received: string[] = [];

	async save(fields: DraftFields, version: number) {
		const fate = this.plan.shift();
		if (fate === "down") throw new Error("offline");
		if (fate === "declined") throw new SignInDeclinedError();
		if (fate === "hangs") return never();
		if (version !== this.version) return CONFLICT;
		this.store(fields);
		if (fate === "lost") throw new Error("connection reset");
		return { ok: true, value: { version: this.version } } as const;
	}

	store(fields: DraftFields) {
		this.version += 1;
		// As the server keeps it: trimmed.
		this.fields = draft(String(fields.answers.reason).trim());
		this.received.push(String(fields.answers.reason));
	}

	async read() {
		return { version: this.version, fields: this.fields };
	}
}

let server: FakeServer;
let state: SaveState;
let saver: DraftSaver;

beforeEach(() => {
	vi.useFakeTimers();
	server = new FakeServer();
	state = { status: "saved" };
	saver = createDraftSaver({
		version: 1,
		questionnaire: CURRENT_QUESTIONNAIRE,
		server,
		onState: (next) => {
			state = next;
		},
	});
});
afterEach(() => vi.useRealTimers());

describe("createDraftSaver", () => {
	it("sends only the last of several quick changes", async () => {
		saver.change(draft("A"));
		saver.change(draft("AB"));
		expect(saver.isUnsaved()).toBe(true);
		await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS);
		expect(server.received).toEqual(["AB"]);
		expect(state).toEqual({ status: "saved" });
		expect(saver.isUnsaved()).toBe(false);
	});

	it("keeps what failed and saves it, with what came later, on a new try", async () => {
		server.plan.push("down");
		saver.change(draft("A"));
		expect(await saver.flush()).toBeNull();
		expect(state).toMatchObject({ status: "failed", stale: false });
		expect(saver.isUnsaved()).toBe(true);
		saver.change(draft("AB"));
		expect(await saver.flush()).toBe(2);
		expect(server.received).toEqual(["AB"]);
	});

	it("gives up on a save that never answers, and can try again", async () => {
		server.plan.push("hangs");
		saver.change(draft("A"));
		const leaving = saver.flush();
		await vi.advanceTimersByTimeAsync(SAVE_TIMEOUT_MS);
		expect(await leaving).toBeNull();
		expect(state).toMatchObject({ status: "failed", stale: false });
		expect(await saver.flush()).toBe(2);
		expect(state).toEqual({ status: "saved" });
	});

	it("does not take its own save, whose answer was lost, for someone else's", async () => {
		server.plan.push("lost");
		saver.change(draft("A "));
		expect(await saver.flush()).toBeNull();
		saver.change(draft("AB"));
		expect(await saver.flush()).toBe(3);
		expect(server.fields.answers).toEqual({ reason: "AB" });
	});

	it("still reports a change made elsewhere after a lost answer", async () => {
		server.plan.push("lost");
		saver.change(draft("A"));
		await saver.flush();
		server.store(draft("Outra aba"));
		saver.change(draft("AB"));
		expect(await saver.flush()).toBeNull();
		expect(state).toMatchObject({ status: "failed", stale: true });
		expect(server.fields.answers).toEqual({ reason: "Outra aba" });
	});

	it("reports a conflict at once when every save was answered", async () => {
		server.store(draft("Outra aba"));
		saver.change(draft("A"));
		expect(await saver.flush()).toBeNull();
		expect(state).toMatchObject({ status: "failed", message: "Alterado", stale: true });
		saver.abandon();
		expect(saver.isUnsaved()).toBe(false);
	});

	it("does not ask to sign in again at every letter after the person gave up", async () => {
		server.plan.push("declined");
		saver.change(draft("A"));
		expect(await saver.flush()).toBeNull();
		expect(state).toMatchObject({ status: "failed", message: SESSION_ENDED });
		expect(saver.isWaitingForPerson()).toBe(true);
		saver.change(draft("AB"));
		await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS * 2);
		expect(server.received).toEqual([]);
		expect(state).toMatchObject({ status: "failed" });
		expect(await saver.flush()).toBe(2);
		expect(server.received).toEqual(["AB"]);
		expect(saver.isWaitingForPerson()).toBe(false);
	});
});
