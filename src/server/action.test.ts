import { isNotFound, isRedirect } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { DomainError, SessionEndedError } from "../core/use-cases/context.ts";
import {
	clinicOnly,
	clinicRequest,
	clinicSlugIn,
	clinicUpload,
	clinicUploadForm,
	orNotFound,
	orSignIn,
	runAction,
	uploadedBytes,
} from "./action.ts";

describe("clinicSlugIn", () => {
	it("reads a well-formed slug", () => {
		expect(clinicSlugIn({ clinicSlug: "clinica-exemplo" })).toBe("clinica-exemplo");
	});

	it("answers an empty slug for anything else", () => {
		const received = [undefined, null, "exemplo", {}, { clinicSlug: 7 }];
		for (const value of received) expect(clinicSlugIn(value)).toBe("");
		expect(clinicSlugIn({ clinicSlug: "../Outra" })).toBe("");
		expect(clinicSlugIn({ clinicSlug: "a".repeat(81) })).toBe("");
	});
});

describe("clinic validators", () => {
	it("keeps the input untouched and drops everything else", () => {
		const received = { clinicSlug: "exemplo", input: { name: 1 }, extra: true };
		expect(clinicRequest<{ name: number }>()(received)).toEqual({
			clinicSlug: "exemplo",
			input: { name: 1 },
		});
		expect(clinicOnly(received)).toEqual({ clinicSlug: "exemplo" });
	});
});

describe("clinic uploads", () => {
	const file = new Blob([new Uint8Array([1, 2, 3])], { type: "text/html" });

	it("reads the slug from the form", () => {
		expect(clinicSlugIn(clinicUploadForm("exemplo", file))).toBe("exemplo");
		expect(clinicSlugIn(clinicUploadForm("../Outra", file))).toBe("");
		expect(clinicSlugIn(new FormData())).toBe("");
	});

	it("hands the file to the handler as the unchecked input", async () => {
		const received = clinicUpload(clinicUploadForm("exemplo", file));
		expect(received.clinicSlug).toBe("exemplo");
		expect(await uploadedBytes(received.input)).toEqual(new Uint8Array([1, 2, 3]));
	});

	it("answers no bytes for anything that is not a file", async () => {
		const form = new FormData();
		form.set("clinicSlug", "exemplo");
		form.set("file", "texto");
		expect(await uploadedBytes(clinicUpload(form).input)).toBeUndefined();
		const notAForm = { clinicSlug: "exemplo", file } as unknown as FormData;
		expect(clinicUpload(notAForm).input).toBeUndefined();
		expect(await uploadedBytes(undefined)).toBeUndefined();
	});
});

describe("runAction", () => {
	it("answers the value", async () => {
		expect(await runAction(async () => 7)).toEqual({ ok: true, value: 7 });
	});

	it("turns expected failures into a message", async () => {
		const domain = await runAction(async () => {
			throw new DomainError("invalid", "Nome repetido.");
		});
		expect(domain).toEqual({ ok: false, message: "Nome repetido.", code: "invalid" });
		const invalid = await runAction(async () => z.string("Informe o nome.").parse(1));
		expect(invalid).toEqual({
			ok: false,
			message: "Informe o nome.",
			problems: [{ path: "", message: "Informe o nome." }],
		});
	});

	it("says which field a rule refused", async () => {
		const refused = await runAction(async () => {
			throw new DomainError("invalid", "Nome repetido.", "name");
		});
		expect(refused).toEqual({
			ok: false,
			message: "Nome repetido.",
			code: "invalid",
			problems: [{ path: "name", message: "Nome repetido." }],
		});
	});

	it("places each problem of the input, inside lists too", async () => {
		const schema = z.object({
			name: z.string().min(1, "Informe o nome."),
			guardians: z.array(z.object({ phone: z.string().min(3, "Celular inválido.") })),
		});
		const guardians = [{ phone: "123" }, { phone: "1" }];
		const invalid = await runAction(async () => schema.parse({ name: "", guardians }));
		expect(invalid).toMatchObject({
			problems: [
				{ path: "name", message: "Informe o nome." },
				{ path: "guardians.1.phone", message: "Celular inválido." },
			],
		});
	});

	it("names every problem of the input at once, each once", async () => {
		const schema = z.object({
			description: z.string().max(2, "A descrição é longa."),
			notes: z.string().max(2, "As observações são longas."),
			other: z.string().max(2, "As observações são longas."),
		});
		const invalid = await runAction(async () =>
			schema.parse({ description: "abc", notes: "abc", other: "abc" }),
		);
		expect(invalid).toMatchObject({
			ok: false,
			message: "A descrição é longa. As observações são longas.",
		});
	});

	it("sends a request whose session ended to the login page", async () => {
		const thrown = await runAction(async () => {
			throw new SessionEndedError();
		}).catch((error) => error);
		expect(isRedirect(thrown)).toBe(true);
		expect(thrown.options.to).toBe("/login");
	});

	it("lets anything else through", async () => {
		const failing = runAction(async () => {
			throw new Error("boom");
		});
		await expect(failing).rejects.toThrow("boom");
	});
});

describe("orNotFound", () => {
	const caught = (read: () => Promise<unknown>) =>
		orNotFound(read).catch((error) => error);

	it("answers the value", async () => {
		expect(await orNotFound(async () => 7)).toBe(7);
	});

	it("turns a missing record and a malformed id into 'not found'", async () => {
		const missing = await caught(async () => {
			throw new DomainError("not_found", "Atendimento não encontrado.");
		});
		const malformed = await caught(async () => z.string().max(3).parse("abcdef"));
		expect(isNotFound(missing)).toBe(true);
		expect(isNotFound(malformed)).toBe(true);
	});

	it("lets anything else through", async () => {
		const refused = await caught(async () => {
			throw new DomainError("invalid", "Valor inválido.");
		});
		expect(refused).toBeInstanceOf(DomainError);
	});
});

describe("orSignIn", () => {
	it("sends a read whose session ended to the login and lets the rest through", async () => {
		expect(await orSignIn(async () => 7)).toBe(7);
		const ended = await orSignIn(async () => {
			throw new SessionEndedError();
		}).catch((error: unknown) => error);
		expect(isRedirect(ended)).toBe(true);
		const other = new Error("disk full");
		await expect(orSignIn(() => Promise.reject(other))).rejects.toBe(other);
	});
});
