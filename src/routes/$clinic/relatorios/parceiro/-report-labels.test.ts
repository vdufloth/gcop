import { describe, expect, it } from "vitest";
import {
	entryOrigin,
	reportRunningHead,
	reportShareText,
	reportTitle,
} from "./-report-labels.ts";

const report = {
	partner: { id: "p1", name: "Parceira A", active: true },
	month: "2027-03",
	commissionTotalCents: 40_000,
	materialTotalCents: 5_000,
	totalCents: 45_000,
};

describe("entryOrigin", () => {
	it("names an appointment and a contract by what they are", () => {
		expect(entryOrigin("appointment", "2027-03-10")).toBe("Atendimento de 10/03/2027");
		expect(entryOrigin("contract", "2027-03-10")).toBe("Contrato de 10/03/2027");
	});
});

describe("reportTitle and reportRunningHead", () => {
	it("name the partner and the month, nothing else", () => {
		expect(reportTitle(report)).toBe("Repasse – Parceira A – 2027-03");
		expect(reportRunningHead(report)).toBe("Parceira A – março de 2027");
	});
});

describe("reportShareText", () => {
	it("carries the partner, the month and the three totals", () => {
		// Amounts use a non-breaking space after "R$" (`formatBRL`).
		expect(reportShareText(report).replaceAll("\u00a0", " ")).toBe(
			[
				"Repasse – Parceira A – março de 2027",
				"Comissões: R$ 400,00",
				"Material: R$ 50,00",
				"Total a receber: R$ 450,00",
			].join("\n"),
		);
	});
});
