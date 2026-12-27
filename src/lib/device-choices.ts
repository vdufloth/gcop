/*
 * What this user last chose on this device, per clinic and user, so the next
 * visit starts from it. Only ids of settings and flags are stored here, never
 * anything about a patient.
 */

/**
 * The last choices made in the appointment form: partner, payment method and the
 * invoice switch, with whether the invoice was already issued.
 */
export interface AppointmentChoices {
	partnerId: string;
	paymentMethodId: string;
	hasInvoice: boolean;
	invoiceIssued: boolean;
}

/** Who the choices belong to. */
export interface ChoicesOwner {
	clinic: string;
	userId: string;
}

/** The part of `Storage` this module uses (`window.localStorage` fits). */
export type ChoicesStorage = Pick<Storage, "getItem" | "setItem">;

/** The option of the partner report: patients shown by initials. */
export interface ReportChoices {
	hidePatientNames: boolean;
}

/** Part of the stored key: changing one forgets what every device remembers. */
type ChoiceKind = "entry-choices" | "report-choices";

function keyOf(kind: ChoiceKind, owner: ChoicesOwner): string {
	return `gcop:${kind}:${owner.clinic}:${owner.userId}`;
}

/** What is stored under a key, parsed; null when absent, blocked or not JSON. */
function storedUnder(storage: ChoicesStorage | null, key: string): unknown {
	try {
		const stored = storage?.getItem(key);
		return stored ? JSON.parse(stored) : null;
	} catch {
		return null;
	}
}

/** A storage that is full or blocked is ignored: remembering is a convenience. */
function storeUnder(storage: ChoicesStorage, key: string, choices: object): void {
	try {
		storage.setItem(key, JSON.stringify(choices));
	} catch {
		// Private mode or quota: nothing to do.
	}
}

function text(value: unknown): string | undefined {
	return typeof value === "string" && value.length <= 64 ? value : undefined;
}

/** Keeps only the fields that have the expected type; anything else is dropped. */
function knownChoices(stored: unknown): Partial<AppointmentChoices> {
	if (typeof stored !== "object" || stored === null) return {};
	const { partnerId, paymentMethodId, hasInvoice, invoiceIssued } = stored as Record<
		string,
		unknown
	>;
	const known: Partial<AppointmentChoices> = {};
	if (text(partnerId) !== undefined) known.partnerId = text(partnerId);
	if (text(paymentMethodId) !== undefined)
		known.paymentMethodId = text(paymentMethodId);
	if (typeof hasInvoice === "boolean") known.hasInvoice = hasInvoice;
	if (typeof invoiceIssued === "boolean") known.invoiceIssued = invoiceIssued;
	return known;
}

/**
 * The choices remembered for this clinic and user; empty when there are none,
 * the storage is unavailable or what is stored is not what this module wrote.
 *
 * Example: `readAppointmentChoices(window.localStorage, { clinic: "exemplo", userId })`
 * → `{ partnerId: "…", hasInvoice: true }`.
 */
export function readAppointmentChoices(
	storage: ChoicesStorage | null,
	owner: ChoicesOwner,
): Partial<AppointmentChoices> {
	return knownChoices(storedUnder(storage, keyOf("entry-choices", owner)));
}

/**
 * Remembers the given choices on top of the ones already kept. A storage that
 * is full or blocked is ignored: remembering is a convenience.
 *
 * Example: `rememberAppointmentChoices(window.localStorage, owner, { hasInvoice: true })`.
 */
export function rememberAppointmentChoices(
	storage: ChoicesStorage | null,
	owner: ChoicesOwner,
	choices: Partial<AppointmentChoices>,
): void {
	if (!storage) return;
	const merged = {
		...readAppointmentChoices(storage, owner),
		...knownChoices(choices),
	};
	storeUnder(storage, keyOf("entry-choices", owner), merged);
}

/**
 * The option remembered for the partner report; full names when there is none
 * or what is stored is not what this module wrote.
 *
 * Example: `readReportChoices(window.localStorage, owner)` →
 * `{ hidePatientNames: false }`.
 */
export function readReportChoices(
	storage: ChoicesStorage | null,
	owner: ChoicesOwner,
): ReportChoices {
	const stored = storedUnder(storage, keyOf("report-choices", owner));
	const hide =
		typeof stored === "object" && stored !== null && "hidePatientNames" in stored
			? stored.hidePatientNames
			: false;
	return { hidePatientNames: hide === true };
}

/**
 * Remembers the option of the partner report for the next time it opens.
 *
 * Example: `rememberReportChoices(window.localStorage, owner, { hidePatientNames: true })`.
 */
export function rememberReportChoices(
	storage: ChoicesStorage | null,
	owner: ChoicesOwner,
	choices: ReportChoices,
): void {
	if (!storage) return;
	const known: ReportChoices = { hidePatientNames: choices.hidePatientNames === true };
	storeUnder(storage, keyOf("report-choices", owner), known);
}

/** The browser's storage, or null on the server and where it is blocked. */
export function deviceStorage(): ChoicesStorage | null {
	try {
		return typeof window === "undefined" ? null : window.localStorage;
	} catch {
		return null;
	}
}
