/**
 * The last choices made in the entry form, kept on this device so the next
 * entry starts with them: partner, payment method and the invoice switch.
 * Per clinic and user. Only ids of settings and a flag are stored here, never
 * anything about a patient.
 */
export interface EntryChoices {
	partnerId: string;
	paymentMethodId: string;
	hasInvoice: boolean;
}

/** Who the choices belong to. */
export interface ChoicesOwner {
	clinic: string;
	userId: string;
}

/** The part of `Storage` this module uses (`window.localStorage` fits). */
export type ChoicesStorage = Pick<Storage, "getItem" | "setItem">;

function keyOf(owner: ChoicesOwner): string {
	return `gcop:entry-choices:${owner.clinic}:${owner.userId}`;
}

function text(value: unknown): string | undefined {
	return typeof value === "string" && value.length <= 64 ? value : undefined;
}

/** Keeps only the fields that have the expected type; anything else is dropped. */
function knownChoices(stored: unknown): Partial<EntryChoices> {
	if (typeof stored !== "object" || stored === null) return {};
	const { partnerId, paymentMethodId, hasInvoice } = stored as Record<string, unknown>;
	const known: Partial<EntryChoices> = {};
	if (text(partnerId) !== undefined) known.partnerId = text(partnerId);
	if (text(paymentMethodId) !== undefined)
		known.paymentMethodId = text(paymentMethodId);
	if (typeof hasInvoice === "boolean") known.hasInvoice = hasInvoice;
	return known;
}

/**
 * The choices remembered for this clinic and user; empty when there are none,
 * the storage is unavailable or what is stored is not what this module wrote.
 *
 * Example: `readEntryChoices(window.localStorage, { clinic: "exemplo", userId })`
 * → `{ partnerId: "…", hasInvoice: true }`.
 */
export function readEntryChoices(
	storage: ChoicesStorage | null,
	owner: ChoicesOwner,
): Partial<EntryChoices> {
	try {
		const stored = storage?.getItem(keyOf(owner));
		return stored ? knownChoices(JSON.parse(stored)) : {};
	} catch {
		return {};
	}
}

/**
 * Remembers the given choices on top of the ones already kept. A storage that
 * is full or blocked is ignored: remembering is a convenience.
 *
 * Example: `rememberEntryChoices(window.localStorage, owner, { hasInvoice: true })`.
 */
export function rememberEntryChoices(
	storage: ChoicesStorage | null,
	owner: ChoicesOwner,
	choices: Partial<EntryChoices>,
): void {
	if (!storage) return;
	const merged = { ...readEntryChoices(storage, owner), ...knownChoices(choices) };
	try {
		storage.setItem(keyOf(owner), JSON.stringify(merged));
	} catch {
		// Private mode or quota: nothing to do.
	}
}

/** The browser's storage, or null on the server and where it is blocked. */
export function deviceStorage(): ChoicesStorage | null {
	try {
		return typeof window === "undefined" ? null : window.localStorage;
	} catch {
		return null;
	}
}
