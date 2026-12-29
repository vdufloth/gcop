import { z } from "zod";
import "./zod-setup.ts";
import { clockIn, type IsoDate, todayIn } from "../domain/dates.ts";
import { describeDevice } from "../domain/device.ts";
import type { OpenSession, SessionAccount } from "../ports/index.ts";
import { type ClinicContext, DomainError, SessionEndedError } from "./context.ts";

/** An open session as "Minha conta" shows it. Nothing in it signs anyone in. */
export interface SessionView {
	id: string;
	/** "Chrome no Windows". */
	device: string;
	/** When it signed in, in the clinic's time zone. */
	startedAt: { date: IsoDate; time: string };
	/** The day of the last use noted (once a day at most). */
	lastUsedOn: IsoDate;
	/** The session of this very request. */
	isCurrent: boolean;
}

/** Longer than any id the authentication library makes. */
const MAX_ID_LENGTH = 128;

const endSessionInput = z.object({
	id: z
		.string({ error: "Escolha a sessão a encerrar." })
		.min(1, "Escolha a sessão a encerrar.")
		.max(MAX_ID_LENGTH, "Escolha a sessão a encerrar."),
});

export type EndSessionInput = z.input<typeof endSessionInput>;

/** This one first, then the latest used. */
function byUse(one: OpenSession, other: OpenSession): number {
	return (
		Number(other.isCurrent) - Number(one.isCurrent) ||
		other.lastUsedAt.getTime() - one.lastUsedAt.getTime() ||
		other.startedAt.getTime() - one.startedAt.getTime()
	);
}

/**
 * Where the signed-in user's account is open. Whose sessions they are comes
 * from the context, never from input. The IP address, though stored, is left
 * out: behind a phone operator it says nothing to who reads it.
 *
 * Example: `listOwnSessions(sessionAccount, context)` → `[{ id: "…", device:
 * "Safari no iPhone", isCurrent: true, … }]`.
 */
export async function listOwnSessions(
	account: SessionAccount,
	{ userId, clinic: { timeZone } }: Pick<ClinicContext, "userId" | "clinic">,
): Promise<SessionView[]> {
	const sessions = await account.openSessions(userId);
	if (sessions === "signed_out") throw new SessionEndedError();
	return sessions.sort(byUse).map((session) => ({
		id: session.id,
		device: describeDevice(session.userAgent),
		startedAt: {
			date: todayIn(timeZone, session.startedAt),
			time: clockIn(timeZone, session.startedAt),
		},
		lastUsedOn: todayIn(timeZone, session.lastUsedAt),
		isCurrent: session.isCurrent,
	}));
}

/**
 * Ends one other session of the signed-in user. Ending one that is already
 * over is fine, and an id of someone else's session gets that same answer: it
 * is not ended, and nothing tells that it exists.
 *
 * Example: `endOwnSession(sessionAccount, context, { id })`.
 */
export async function endOwnSession(
	account: SessionAccount,
	{ userId }: Pick<ClinicContext, "userId">,
	rawInput: unknown,
): Promise<void> {
	const { id: sessionId } = endSessionInput.parse(rawInput);
	const outcome = await account.endSession({ userId, sessionId });
	if (outcome === "signed_out") throw new SessionEndedError();
	if (outcome === "current") {
		throw new DomainError(
			"invalid",
			"Para encerrar a sessão deste aparelho, use “Sair”.",
		);
	}
}

/**
 * Ends every session of the signed-in user but the one asking; answers how many.
 *
 * Example: `endOtherSessions(sessionAccount, context)` → `{ ended: 2 }`.
 */
export async function endOtherSessions(
	account: SessionAccount,
	{ userId }: Pick<ClinicContext, "userId">,
): Promise<{ ended: number }> {
	const ended = await account.endOtherSessions(userId);
	if (ended === "signed_out") throw new SessionEndedError();
	return { ended };
}
