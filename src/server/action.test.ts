import { describe, expect, it } from "vitest";
import { z } from "zod";
import { DomainError } from "../core/use-cases/context.ts";
import { clinicOnly, clinicRequest, clinicSlugIn, runAction } from "./action.ts";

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

describe("runAction", () => {
	it("answers the value", async () => {
		expect(await runAction(async () => 7)).toEqual({ ok: true, value: 7 });
	});

	it("turns expected failures into a message", async () => {
		const domain = await runAction(async () => {
			throw new DomainError("invalid", "Nome repetido.");
		});
		expect(domain).toEqual({ ok: false, message: "Nome repetido." });
		const invalid = await runAction(async () => z.string("Informe o nome.").parse(1));
		expect(invalid).toEqual({ ok: false, message: "Informe o nome." });
	});

	it("lets anything else through", async () => {
		const failing = runAction(async () => {
			throw new Error("boom");
		});
		await expect(failing).rejects.toThrow("boom");
	});
});
