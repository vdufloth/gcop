import { describe, expect, it } from "vitest";
import { clinicHead, failedScreen, pageTitle, rootTitle } from "./page-title.ts";

describe("pageTitle", () => {
	it("joins the screen, the clinic and the app", () => {
		expect(pageTitle("Atendimentos", "Clínica Exemplo")).toBe(
			"Atendimentos · Clínica Exemplo · GCOP",
		);
		expect(pageTitle("Entrar")).toBe("Entrar · GCOP");
		expect(pageTitle()).toBe("GCOP");
	});
});

describe("clinicHead", () => {
	const context = { shell: { clinic: { name: "Clínica Exemplo" } } };

	it("titles a clinic screen", () => {
		expect(clinicHead("Retornos", { status: "success", context })).toEqual({
			meta: [{ title: "Retornos · Clínica Exemplo · GCOP" }],
		});
	});

	it("names a screen that was not found or failed instead of the screen", () => {
		const title = (match: Parameters<typeof clinicHead>[1]) =>
			clinicHead("Paciente", match).meta[0].title;
		expect(title({ status: "notFound", context })).toBe(
			"Página não encontrada · Clínica Exemplo · GCOP",
		);
		expect(title({ status: "success", _notFound: true, context })).toBe(
			"Página não encontrada · Clínica Exemplo · GCOP",
		);
		expect(title({ status: "error", error: new Error("x"), context })).toBe(
			"Algo deu errado · Clínica Exemplo · GCOP",
		);
	});

	it("leaves the clinic out when the clinic itself is unknown", () => {
		expect(clinicHead("", { status: "notFound", context: {} }).meta[0].title).toBe(
			"Página não encontrada · GCOP",
		);
	});
});

describe("failedScreen", () => {
	it("says there is no connection when the error is the network's", () => {
		expect(
			failedScreen({ status: "error", error: new TypeError("Failed to fetch") }),
		).toBe("Sem conexão");
	});

	it("is null for a screen that was shown", () => {
		expect(failedScreen({ status: "success" })).toBeNull();
	});
});

describe("rootTitle", () => {
	it("is the app's name, or what went wrong with any screen of the page", () => {
		expect(rootTitle([{ status: "success" }])).toBe("GCOP");
		expect(rootTitle([{ status: "success" }, { status: "notFound" }])).toBe(
			"Página não encontrada · GCOP",
		);
	});
});
