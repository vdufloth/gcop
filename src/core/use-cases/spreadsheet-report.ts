import { formatRowNote, type RowNote } from "../domain/spreadsheet/grid.ts";
import {
	formatParityLine,
	formatParityNote,
	type ParityReport,
} from "../domain/spreadsheet/parity.ts";
import { counted } from "../domain/text.ts";
import type {
	SpreadsheetImportResult,
	SpreadsheetRowCounts,
} from "./spreadsheet-import.ts";
import type { SpreadsheetParityResult } from "./spreadsheet-parity.ts";
import type { SpreadsheetCreated } from "./spreadsheet-run.ts";

/*
 * What the import and the parity check say on the terminal. Only sheets, row
 * numbers, counts and differences: never a patient's name or an amount of a
 * row, so the output can be pasted anywhere.
 */

function noteLines(title: string, notes: readonly RowNote[]): string[] {
	if (notes.length === 0) return [];
	return [
		`${title} (${notes.length}):`,
		...notes.map((note) => `  ${formatRowNote(note)}`),
	];
}

function rowLines(rows: SpreadsheetRowCounts): string[] {
	const leftOut = (count: number) =>
		count === 0 ? "" : ` (${count} sem valor, de fora)`;
	return [
		"Linhas lidas da planilha:",
		`  Atendimentos: ${counted(rows.appointments, "atendimento", "atendimentos")} e ${counted(rows.contracts, "contrato", "contratos")}${leftOut(rows.appointmentsWithoutAmount)}`,
		`  Recebimentos: ${counted(rows.receipts, "recebimento", "recebimentos")}${leftOut(rows.receiptsWithoutAmount)}`,
		`  Retornos: ${counted(rows.followUps, "retorno", "retornos")}`,
		`  Custos Fixos: ${counted(rows.fixedCosts, "custo fixo", "custos fixos")}`,
		`  Pessoas: ${counted(rows.patients, "paciente", "pacientes")} e ${counted(rows.payers, "pagador", "pagadores")}`,
	];
}

function createdLines(created: SpreadsheetCreated, dryRun: boolean): string[] {
	return [
		dryRun ? "Seria criado na clínica:" : "Criado na clínica:",
		`  ${counted(created.partners, "parceiro", "parceiros")}, ${counted(created.procedures, "procedimento", "procedimentos")}, ${counted(created.paymentMethods, "forma de pagamento", "formas de pagamento")}`,
		`  ${counted(created.patients, "paciente", "pacientes")}, ${counted(created.payers, "pagador", "pagadores")}`,
		`  ${counted(created.appointments + created.contracts, "lançamento", "lançamentos")}, ${counted(created.receipts, "recebimento", "recebimentos")}, ${counted(created.followUps, "retorno", "retornos")}`,
		`  ${counted(created.fixedCosts, "custo fixo", "custos fixos")} com ${counted(created.fixedCostMonths, "valor de mês", "valores de mês")}`,
	];
}

const STATUS_LINE: Record<SpreadsheetImportResult["status"], string> = {
	imported: "Importação concluída.",
	validated: "Simulação concluída: nada foi gravado.",
	rejected: "Importação recusada: nada foi gravado.",
};

/**
 * The lines an import prints.
 *
 * Example: `importReportLines(result).join("\n")`.
 */
export function importReportLines(result: SpreadsheetImportResult): string[] {
	return [
		...(result.rows ? rowLines(result.rows) : []),
		...(result.created
			? createdLines(result.created, result.status === "validated")
			: []),
		...noteLines("Avisos", result.warnings),
		...noteLines("Problemas", result.issues),
		STATUS_LINE[result.status],
	];
}

/**
 * The lines a parity check prints: each difference with its cause, how many
 * figures were equal, what differs by design and what was not compared.
 *
 * Example: `parityReportLines(result).join("\n")`.
 */
export function parityReportLines(result: SpreadsheetParityResult): string[] {
	if (result.status === "rejected") {
		return [...noteLines("Problemas", result.issues), "Paridade não conferida."];
	}
	const { compared, differences, notes, notCompared } = result.report;
	return [
		`Paridade de ${result.year}: ${compared} números comparados, ${compared - differences.length} iguais.`,
		...differences.map((line) => `  ${formatParityLine(line)}`),
		...titled("Diferenças de regra, por definição", notes.map(formatParityNote)),
		...titled("Não comparado", notCompared),
		parityClosingLine(result.report),
	];
}

function titled(title: string, lines: readonly string[]): string[] {
	if (lines.length === 0) return [];
	return [`${title}:`, ...lines.map((line) => `  ${line}`)];
}

/** Says "all explained" only when everything was in fact compared. */
function parityClosingLine(report: ParityReport): string {
	const unexplained = report.differences.filter((line) => line.cause === null).length;
	if (unexplained > 0) {
		return `${counted(unexplained, "diferença", "diferenças")} SEM EXPLICAÇÃO.`;
	}
	if (report.notCompared.length > 0) {
		return `As diferenças encontradas têm causa conhecida, mas a conferência está incompleta: ${counted(report.notCompared.length, "comparação não foi feita", "comparações não foram feitas")}.`;
	}
	return "Todas as diferenças têm causa conhecida.";
}

/**
 * Whether a parity result is acceptable: compared, and nothing unexplained.
 *
 * Example: `parityHolds(result)` → `true`.
 */
export function parityHolds(result: SpreadsheetParityResult): boolean {
	return (
		result.status === "compared" &&
		result.report.differences.every((line) => line.cause !== null)
	);
}
