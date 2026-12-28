import { cleanAnswers } from "../../../../../../core/domain/health-form/answers.ts";
import type { Questionnaire } from "../../../../../../core/domain/health-form/questionnaire.ts";
import type { SaveHealthFormInput } from "../../../../../../core/use-cases/health-forms.ts";
import { inTime, NO_ANSWER } from "../../../../../../lib/in-time.ts";
import {
	failureText,
	SignInDeclinedError,
} from "../../../../../../lib/session-gate.ts";
import type { ActionResult } from "../../../../../../server/action.ts";

/** How long after the last change the draft is sent. */
export const SAVE_DELAY_MS = 800;

const FAILED = "Não foi possível salvar.";

/** What the person fills in; the rest of the draft stays as it was opened. */
export type DraftFields = Omit<SaveHealthFormInput, "id" | "version">;

export type SaveState =
	| { status: "saved" }
	| { status: "saving" }
	/** `stale`: trying again is no use, the draft on the server is another by now. */
	| { status: "failed"; message: string; stale: boolean };

export interface DraftServer {
	save(
		fields: DraftFields,
		version: number,
	): Promise<ActionResult<{ version: number }>>;
	/** The draft as the server has it now. */
	read(): Promise<{ version: number; fields: DraftFields }>;
}

export interface DraftSaver {
	/**
	 * Takes a change; it is sent a moment later. Once the person chose not to
	 * sign in again it only waits for the next `flush`, or every letter typed
	 * would ask again.
	 */
	change(fields: DraftFields): void;
	/**
	 * Sends what is pending now. Answers the draft's version once everything is
	 * saved, or null when it could not be.
	 */
	flush(): Promise<number | null>;
	isUnsaved(): boolean;
	/** The session ended and the person did not sign in: only they try again. */
	isWaitingForPerson(): boolean;
	/** Forgets what was not saved: the person chose to lose it. */
	abandon(): void;
}

const STALE_CODES = ["conflict", "locked", "not_found"];

/** The same text however it was typed: the server trims, and keeps digits only of a CPF. */
function comparable(fields: DraftFields, questionnaire: Questionnaire): string {
	const { name, relationship, rg, cpf } = fields.respondent;
	const text = (value: string | null | undefined) =>
		(value ?? "").replace(/\s+/g, " ").trim();
	return JSON.stringify([
		fields.date,
		cleanAnswers(questionnaire, fields.answers),
		[...fields.reviewedSections].sort(),
		[text(name), relationship || "", text(rg), text(cpf).replace(/\D/g, "")],
	]);
}

/** Whether two states of a draft hold the same thing. */
export function isSameDraft(
	one: DraftFields,
	other: DraftFields,
	questionnaire: Questionnaire,
): boolean {
	return comparable(one, questionnaire) === comparable(other, questionnaire);
}

/**
 * Saves a draft while it is filled in: one save at a time, each over the
 * version the one before it made.
 *
 * A save may be accepted and its answer lost on the way (weak connection).
 * The next one then conflicts with this very editor; so, after a save of
 * unknown outcome, a conflict is first checked against what was sent, and only
 * a draft changed by someone else is reported.
 *
 * Example: `createDraftSaver({ version: 3, questionnaire, server, onState })`.
 */
export function createDraftSaver({
	version: initialVersion,
	questionnaire,
	server,
	onState,
}: {
	version: number;
	questionnaire: Questionnaire;
	server: DraftServer;
	onState: (state: SaveState) => void;
}): DraftSaver {
	let version = initialVersion;
	let pending: DraftFields | null = null;
	let running: Promise<number | null> | null = null;
	let timer: ReturnType<typeof setTimeout> | undefined;
	/** Sent, and nobody knows whether they were accepted. */
	let unsure: DraftFields[] = [];
	let hasDeclined = false;

	/** On a conflict: whether the draft is just as one of the unsure saves left it. */
	async function adoptOwnSave(): Promise<boolean> {
		if (unsure.length === 0) return false;
		const stored = await inTime(server.read());
		if (stored === "timeout") return false;
		if (!unsure.some((sent) => isSameDraft(sent, stored.fields, questionnaire))) {
			return false;
		}
		version = stored.version;
		unsure = [];
		return true;
	}

	/** Sends one save; answers what went wrong, or null when it was accepted. */
	async function send(fields: DraftFields): Promise<SaveState | null> {
		try {
			const result = await inTime(server.save(fields, version));
			if (result === "timeout") {
				unsure.push(fields);
				return { status: "failed", message: NO_ANSWER, stale: false };
			}
			if (result.ok) {
				version = result.value.version;
				unsure = [];
				return null;
			}
			if (result.code === "conflict" && (await adoptOwnSave())) return send(fields);
			const stale = STALE_CODES.includes(result.code ?? "");
			return { status: "failed", message: result.message, stale };
		} catch (error) {
			hasDeclined = error instanceof SignInDeclinedError;
			// Refused for lack of a session: that one surely was not accepted.
			if (!hasDeclined) unsure.push(fields);
			return { status: "failed", message: failureText(error, FAILED), stale: false };
		}
	}

	async function sendAll(): Promise<number | null> {
		while (pending) {
			const fields: DraftFields = pending;
			pending = null;
			onState({ status: "saving" });
			const failure = await send(fields);
			if (failure) {
				// Still to be saved, unless something newer was typed meanwhile.
				pending ??= fields;
				onState(failure);
				return null;
			}
		}
		onState({ status: "saved" });
		return version;
	}

	function flush(): Promise<number | null> {
		clearTimeout(timer);
		hasDeclined = false;
		running ??= sendAll().finally(() => {
			running = null;
		});
		return running;
	}

	return {
		change(fields) {
			pending = fields;
			if (hasDeclined) return;
			onState({ status: "saving" });
			clearTimeout(timer);
			timer = setTimeout(flush, SAVE_DELAY_MS);
		},
		flush,
		isUnsaved: () => pending !== null || running !== null,
		isWaitingForPerson: () => hasDeclined,
		abandon() {
			clearTimeout(timer);
			pending = null;
		},
	};
}
