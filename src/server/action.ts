import { notFound, redirect } from "@tanstack/react-router";
import { ZodError } from "zod";
import { isClinicSlug } from "../core/domain/clinic.ts";
import { DomainError, SessionEndedError } from "../core/use-cases/context.ts";

/** One thing wrong with an input: where, as Zod's path ("guardians.1.name"), and what. */
export interface InputProblem {
	path: string;
	message: string;
}

/**
 * What a mutation answers. Expected failures (validation, duplicate name,
 * record not found) come back as a message to show; anything else is thrown.
 */
export type ActionResult<T> =
	| { ok: true; value: T }
	/** `code` is the `DomainError` code ("conflict": edited elsewhere), when there is one. */
	| {
			ok: false;
			message: string;
			code?: DomainError["code"];
			/**
			 * The same, thing by thing, for a form to show each at its field
			 * (`failureOf`, components/form-dialog.tsx). Absent when the refusal is
			 * not about what was typed in one of them.
			 */
			problems?: InputProblem[];
	  };

function domainFailure({ message, code, field }: DomainError): ActionResult<never> {
	if (field === undefined) return { ok: false, message, code };
	return { ok: false, message, code, problems: [{ path: field, message }] };
}

function inputFailure({ issues }: ZodError): ActionResult<never> {
	// Every problem at once (two texts past their limit): one save shows them all.
	const messages = [...new Set(issues.map((issue) => issue.message))];
	return {
		ok: false,
		message: messages.join(" ") || "Dados inválidos.",
		problems: issues.map(({ path, message }) => ({ path: path.join("."), message })),
	};
}

/**
 * Runs what depends on the session itself, which may end between the clinic
 * middleware and here. Same answer as the middleware gives a request with no
 * session: its browser side then loads the login page.
 *
 * Example: `orSignIn(() => listOwnSessions(sessionAccount(), context))`.
 */
export async function orSignIn<T>(work: () => Promise<T>): Promise<T> {
	try {
		return await work();
	} catch (error) {
		if (error instanceof SessionEndedError) throw redirect({ to: "/login" });
		throw error;
	}
}

export async function runAction<T>(action: () => Promise<T>): Promise<ActionResult<T>> {
	try {
		return { ok: true, value: await orSignIn(action) };
	} catch (error) {
		if (error instanceof DomainError) return domainFailure(error);
		if (error instanceof ZodError) return inputFailure(error);
		throw error;
	}
}

/**
 * Runs the read behind a detail screen. A record that does not exist and an id
 * that could never exist (malformed, too long) both answer "not found", so a
 * mistyped address shows the clinic's not-found page instead of an error.
 *
 * Example: `orNotFound(() => getAppointment(repositories(), context, data.input))`.
 */
export async function orNotFound<T>(read: () => Promise<T>): Promise<T> {
	try {
		return await read();
	} catch (error) {
		if (error instanceof ZodError) throw notFound();
		if (error instanceof DomainError && error.code === "not_found") throw notFound();
		throw error;
	}
}

/**
 * What a screen sends to a clinic server function. `Input` types the call site
 * only: on the server nothing has checked it yet.
 */
export interface ClinicRequest<Input> {
	clinicSlug: string;
	input: Input;
}

/**
 * What a handler receives. `input` is `unknown` on purpose: it is whatever the
 * client sent, and only the use case's Zod schema turns it into typed data. A
 * handler that tries to use it without a use case does not compile.
 */
export interface ReceivedClinicRequest {
	clinicSlug: string;
	input: unknown;
}

/**
 * The clinic slug in what the client sent, or "" (which matches no clinic)
 * when it is missing or is not a slug. The format is defined by `isClinicSlug`.
 *
 * An upload arrives as a form (`FormData`), with the slug in a field of the
 * same name.
 *
 * Example: `clinicSlugIn({ clinicSlug: "exemplo" })` → `"exemplo"`.
 */
export function clinicSlugIn(received: unknown): string {
	if (typeof received !== "object" || received === null) return "";
	const slug =
		received instanceof FormData
			? received.get("clinicSlug")
			: (received as { clinicSlug?: unknown }).clinicSlug;
	return isClinicSlug(slug) ? slug : "";
}

function inputIn(received: unknown): unknown {
	if (typeof received !== "object" || received === null) return undefined;
	return (received as { input?: unknown }).input;
}

/**
 * Validator of a clinic server function that takes input. The call site is
 * typed with `Input`; the handler gets `ReceivedClinicRequest`.
 *
 * Example: `.validator(clinicRequest<CreatePayerInput>())`.
 */
export function clinicRequest<Input>() {
	return (received: ClinicRequest<Input>): ReceivedClinicRequest => ({
		clinicSlug: clinicSlugIn(received),
		input: inputIn(received),
	});
}

/** Validator of a clinic server function that takes nothing but the clinic. */
export function clinicOnly(received: { clinicSlug: string }): { clinicSlug: string } {
	return { clinicSlug: clinicSlugIn(received) };
}

/** The form field an upload's file travels in. */
export const UPLOAD_FIELD = "file";

/**
 * The form a screen sends to a clinic server function that takes one file.
 *
 * Example: `uploadClinicLogo({ data: clinicUploadForm("exemplo", file) })`.
 */
export function clinicUploadForm(clinicSlug: string, file: Blob): FormData {
	const form = new FormData();
	form.set("clinicSlug", clinicSlug);
	form.set(UPLOAD_FIELD, file);
	return form;
}

/**
 * Validator of a clinic server function that takes one file, sent as a form
 * (`clinicUploadForm`). The handler gets the file as `input`, still unchecked:
 * `uploadedBytes` reads it and the use case decides what it is.
 *
 * Example: `.validator(clinicUpload)`.
 */
export function clinicUpload(received: FormData): ReceivedClinicRequest {
	const input = received instanceof FormData ? received.get(UPLOAD_FIELD) : undefined;
	return { clinicSlug: clinicSlugIn(received), input };
}

/**
 * The bytes of an uploaded file, or undefined when what arrived is not a file
 * (the use case then answers "choose a file"). The file's name and declared
 * type are dropped here: nothing downstream may trust them.
 *
 * Example: `saveClinicLogo(repos, context, { bytes: await uploadedBytes(data.input) })`.
 */
export async function uploadedBytes(input: unknown): Promise<Uint8Array | undefined> {
	if (!(input instanceof Blob)) return undefined;
	return new Uint8Array(await input.arrayBuffer());
}
