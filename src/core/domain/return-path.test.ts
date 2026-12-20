import { describe, expect, it } from "vitest";
import {
	clinicOfReturnPath,
	loginPath,
	returnPath,
	returnPathShape,
} from "./return-path.ts";

const MINE = ["exemplo", "outra-clinica"];

describe("returnPath", () => {
	it("keeps a screen of a clinic the user belongs to", () => {
		expect(returnPath("/exemplo", MINE)).toBe("/exemplo");
		expect(returnPath("/exemplo/lancamentos", MINE)).toBe("/exemplo/lancamentos");
		expect(returnPath("/outra-clinica/resumo/2027-03", MINE)).toBe(
			"/outra-clinica/resumo/2027-03",
		);
		expect(returnPath("/exemplo/lancamentos/0190a1b2-c3d4/editar", MINE)).toBe(
			"/exemplo/lancamentos/0190a1b2-c3d4/editar",
		);
	});

	it("lands on / for a clinic the user does not belong to", () => {
		expect(returnPath("/alheia/resumo", MINE)).toBe("/");
		expect(returnPath("/exemplo/resumo", [])).toBe("/");
	});

	it("never leaves the app", () => {
		for (const raw of [
			"//evil.com",
			"//evil.com/exemplo",
			"///evil.com",
			"/\\evil.com",
			"\\\\evil.com",
			"https://evil.com",
			"https://evil.com/exemplo",
			"http:/exemplo",
			"javascript:alert(1)",
			"exemplo/resumo",
			"/exemplo/../login",
			"/exemplo/./resumo",
			"/exemplo/%2F%2Fevil.com",
			"/exemplo//evil.com",
			"/exemplo@evil.com",
			"/exemplo:443/resumo",
			" /exemplo",
			"/exemplo\n/resumo",
			"",
			"/",
			"/login",
			"/api/auth/sign-out",
			`/exemplo/${"a".repeat(600)}`,
			undefined,
			null,
			42,
			["/exemplo"],
		]) {
			expect(returnPath(raw, MINE), String(raw)).toBe("/");
		}
	});

	it("keeps only the known query parameters with plain values", () => {
		expect(returnPath("/exemplo/lancamentos?month=2027-03&status=open", MINE)).toBe(
			"/exemplo/lancamentos?month=2027-03&status=open",
		);
		expect(returnPath("/exemplo/lancamentos?month=2027-03&q=Maria", MINE)).toBe(
			"/exemplo/lancamentos?month=2027-03",
		);
		expect(returnPath("/exemplo/resumo?year=2027#top", MINE)).toBe(
			"/exemplo/resumo?year=2027",
		);
		expect(returnPath("/exemplo/lancamentos?partner=a%20b", MINE)).toBe(
			"/exemplo/lancamentos",
		);
		expect(returnPath("/exemplo/lancamentos?month=2027-03&month=2027-04", MINE)).toBe(
			"/exemplo/lancamentos?month=2027-03",
		);
		expect(returnPath("/exemplo/resumo?redirect=%2F%2Fevil.com", MINE)).toBe(
			"/exemplo/resumo",
		);
	});

	it("keeps every parameter the screens' links and shortcuts use", () => {
		for (const address of [
			"/exemplo/lancamentos?month=2027-03&status=open&kind=contract&partner=0190a1b2-c3d4",
			"/exemplo/lancamentos/novo?kind=contract&payer=0190a1b2-c3d4",
			"/exemplo/lancamentos/novo?patient=0190a1b2-c3d4",
			"/exemplo/lancamentos/em-aberto?show=40",
			"/exemplo/recebimentos?month=2027-03&new=true",
			"/exemplo/retornos?tab=overdue",
			"/exemplo/resumo?year=2027",
			"/exemplo/custos-fixos?year=2027&month=2027-03",
			"/exemplo/relatorios/parceiro?month=2027-03&partner=0190a1b2-c3d4&names=initials",
		]) {
			expect(returnPath(address, MINE)).toBe(address);
		}
	});

	it("takes ASCII only: no encoded slash, lookalike letters, tabs or capitals in the slug", () => {
		for (const raw of [
			"/exemplo%2Fevil",
			"/%65xemplo",
			// Cyrillic "е" in place of the Latin "e".
			"/\u0435xemplo",
			"/exemplo\t/resumo",
			"/Exemplo",
			"/EXEMPLO/resumo",
		]) {
			expect(returnPath(raw, MINE), JSON.stringify(raw)).toBe("/");
		}
	});
});

describe("returnPathShape", () => {
	it("does not know the user yet", () => {
		expect(returnPathShape("/alheia/resumo")).toBe("/alheia/resumo");
		expect(returnPathShape("//evil.com")).toBeNull();
	});
});

describe("loginPath", () => {
	it("carries the way back when there is one", () => {
		expect(loginPath("/exemplo/resumo?year=2027")).toBe(
			"/login?redirect=%2Fexemplo%2Fresumo%3Fyear%3D2027",
		);
	});

	it("is the plain login page otherwise", () => {
		expect(loginPath("/")).toBe("/login");
		expect(loginPath("/login")).toBe("/login");
		expect(loginPath("//evil.com")).toBe("/login");
	});
});

describe("clinicOfReturnPath", () => {
	it("is the first segment of a clinic screen's address", () => {
		expect(clinicOfReturnPath("/exemplo/resumo?year=2027")).toBe("exemplo");
		expect(clinicOfReturnPath("/exemplo")).toBe("exemplo");
	});

	it("is null for anything that is not one", () => {
		for (const raw of [
			"/",
			"",
			"//evil.com/x",
			"https://evil.com",
			"/api/x",
			"/login",
			3,
		]) {
			expect(clinicOfReturnPath(raw)).toBeNull();
		}
	});
});
