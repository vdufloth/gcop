import { describe, expect, it } from "vitest";
import { clinicHead, pageTitle } from "./page-title.ts";

describe("pageTitle", () => {
	it("joins the screen, the clinic and the app", () => {
		expect(pageTitle("Lançamentos", "Clínica Exemplo")).toBe(
			"Lançamentos · Clínica Exemplo · GCOP",
		);
		expect(pageTitle("Entrar")).toBe("Entrar · GCOP");
		expect(pageTitle()).toBe("GCOP");
	});
});

describe("clinicHead", () => {
	it("titles a clinic screen", () => {
		const context = { shell: { clinic: { name: "Clínica Exemplo" } } };
		expect(clinicHead("Retornos", context)).toEqual({
			meta: [{ title: "Retornos · Clínica Exemplo · GCOP" }],
		});
	});
});
