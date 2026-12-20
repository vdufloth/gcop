import {
	daysBetween,
	type IsoDate,
	monthOf,
	monthsOfYear,
} from "../core/domain/dates.ts";
import {
	columnIndex,
	type GridCell,
	type GridValue,
	type SheetGrid,
} from "../core/domain/spreadsheet/grid.ts";
import type { ExampleCost, ExampleData } from "./spreadsheet-fixture.ts";

/*
 * Renders the invented data of `spreadsheet-fixture.ts` as the seven sheets of
 * the 2026 workbook, each cell where the real layout has it.
 */

/** The Excel serial of a date in the 1900 system. */
export function excelSerial(date: IsoDate): number {
	return daysBetween("1899-12-30", date);
}

/** A sheet under construction: cells are put by address ("B4"). */
class SheetDraft {
	readonly name: string;
	private readonly rows: GridCell[][] = [];
	private table: SheetGrid["table"] = null;

	constructor(name: string) {
		this.name = name;
	}

	private put(address: string, cell: GridCell): this {
		const [, letters, digits] = /^([A-Z]+)(\d+)$/.exec(address) as RegExpExecArray;
		const row = Number(digits) - 1;
		const column = columnIndex(letters as string);
		while (this.rows.length <= row) this.rows.push([]);
		const cells = this.rows[row] as GridCell[];
		while (cells.length <= column) cells.push({ value: null, formula: false });
		cells[column] = cell;
		return this;
	}

	/** A value somebody typed. */
	typed(address: string, value: GridValue): this {
		return this.put(address, { value, formula: false });
	}

	/** The cached result of a formula. */
	computed(address: string, value: GridValue): this {
		return this.put(address, { value, formula: true });
	}

	titles(row: number, titles: Record<string, string>): this {
		for (const [column, title] of Object.entries(titles)) {
			this.typed(`${column}${row}`, title);
		}
		return this;
	}

	withTable(headerRow: number, lastRow: number): this {
		this.table = { headerRow, lastRow };
		return this;
	}

	grid(): SheetGrid {
		return { name: this.name, rows: this.rows, table: this.table };
	}
}

function parametersSheet(data: ExampleData): SheetGrid {
	const sheet = new SheetDraft("Parâmetros")
		.titles(4, {
			A: "PARCEIROS E COMISSÕES",
			E: "FORMAS DE PAGAMENTO",
			G: "PROCEDIMENTOS",
		})
		.titles(5, { A: "Parceiro", B: "% Comissão" })
		.typed("A11", "Sem parceiro")
		.typed("B11", 0)
		.typed("A14", "Alíquota sobre Nota Fiscal")
		.typed("B14", data.taxRate)
		.typed("A17", "Dias de antecedência para avisar")
		.typed("B17", data.alertDays)
		.typed("A20", "Ano de referência")
		.typed("B20", data.year);
	data.partners.forEach((partner, index) => {
		sheet.typed(`A${6 + index}`, partner.name).typed(`B${6 + index}`, partner.rate);
	});
	data.paymentMethods.forEach((name, index) => {
		sheet.typed(`E${5 + index}`, name);
	});
	data.procedures.forEach((name, index) => {
		sheet.typed(`G${5 + index}`, name);
	});
	return sheet.grid();
}

const brDate = (date: IsoDate) => date.split("-").reverse().join("/");

function appointmentsSheet(data: ExampleData): SheetGrid {
	const sheet = new SheetDraft("Atendimentos").titles(3, {
		A: "ID do Atendimento",
		B: "Data",
		C: "Paciente",
		D: "Procedimento",
		E: "Parceiro",
		F: "Valor do Serviço (R$)",
		G: "Nota Fiscal",
		K: "Material a Repassar (R$)",
		Q: "Observações",
	});
	data.appointments.forEach((row, index) => {
		const at = (column: string) => `${column}${4 + index}`;
		sheet
			.computed(at("A"), row.id)
			.typed(at("B"), row.dateAsText ? brDate(row.date) : excelSerial(row.date))
			.typed(at("C"), row.name)
			.typed(at("D"), row.procedure)
			.typed(at("E"), row.partner)
			.typed(at("F"), row.amount)
			.typed(at("G"), row.invoice)
			.typed(at("K"), row.material)
			.typed(at("Q"), row.notes);
	});
	const blankRow = 4 + data.appointments.length;
	// A row of the table nobody filled yet, and the totals below the table.
	sheet.computed(`A${blankRow}`, "").withTable(3, blankRow);
	sheet.typed(`A${blankRow + 1}`, "TOTAIS").computed(`F${blankRow + 1}`, 0);
	return sheet.grid();
}

function receiptsSheet(data: ExampleData): SheetGrid {
	const sheet = new SheetDraft("Recebimentos").titles(3, {
		A: "Data do Recebimento",
		B: "ID do Atendimento",
		E: "Valor Recebido (R$)",
		F: "Forma de Pagamento",
		M: "Observações",
	});
	data.receipts.forEach((row, index) => {
		const at = (column: string) => `${column}${4 + index}`;
		sheet
			.typed(at("A"), excelSerial(row.date))
			.typed(at("B"), row.appointmentId)
			.typed(at("E"), row.amount)
			.typed(at("F"), row.method);
	});
	const lastRow = 3 + data.receipts.length;
	sheet.withTable(3, lastRow).typed(`A${lastRow + 1}`, "TOTAIS");
	return sheet.computed(`E${lastRow + 1}`, 0).grid();
}

const OPEN_STATUSES = ["Agendado", "Não Agendado", null];

function panelOf(data: ExampleData): Record<string, number> {
	const withStatus = (status: string) =>
		data.followUps.filter((row) => (row.status ?? "Não Agendado") === status).length;
	const overdue = data.followUps.filter(
		(row) =>
			row.due !== null &&
			row.due < data.computedOn &&
			OPEN_STATUSES.includes(row.status),
	).length;
	return {
		J: overdue,
		K: withStatus("Não Agendado"),
		L: withStatus("Agendado"),
		M: withStatus("Compareceu"),
		N: withStatus("Desistiu"),
	};
}

function followUpsSheet(data: ExampleData): SheetGrid {
	const sheet = new SheetDraft("Retornos").titles(3, {
		A: "ID do Atendimento",
		B: "Paciente",
		F: "Retorno Previsto",
		G: "Status",
		H: "Dias Restantes",
		J: "Atrasados",
		K: "Não Agendados",
		L: "Agendados",
		M: "Compareceram",
		N: "Desistiram",
	});
	data.followUps.forEach((row, index) => {
		const at = (column: string) => `${column}${4 + index}`;
		const counts = row.due !== null && OPEN_STATUSES.includes(row.status);
		const owner = data.appointments.find((each) => each.id === row.appointmentId);
		sheet.typed(at("A"), row.appointmentId).typed(at("G"), row.status);
		if (row.typedPatient !== null) sheet.typed(at("B"), row.typedPatient);
		else sheet.computed(at("B"), owner?.name ?? "");
		sheet.typed(at("F"), row.due === null ? null : excelSerial(row.due));
		const daysLeft = counts ? daysBetween(data.computedOn, row.due as IsoDate) : 99999;
		sheet.computed(at("H"), daysLeft);
	});
	for (const [column, count] of Object.entries(panelOf(data))) {
		sheet.computed(`${column}4`, count);
	}
	return sheet.withTable(3, 3 + Math.max(1, data.followUps.length)).grid();
}

const MONTH_COLUMNS = ["D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O"];

/** What a fixed cost counts in a month, as the sheet computes it. */
function costIn(cost: ExampleCost, monthNumber: number): number {
	return cost.typed[monthNumber] ?? cost.standard ?? 0;
}

function fixedCostsSheet(data: ExampleData): SheetGrid {
	const sheet = new SheetDraft("Custos Fixos").titles(4, {
		A: "Descrição",
		B: "Categoria",
		C: "Valor Padrão (R$)",
	});
	const months = monthsOfYear(data.year);
	const totalRow = 5 + data.costs.length + 1;
	MONTH_COLUMNS.forEach((column, index) => {
		sheet.computed(`${column}4`, excelSerial(`${months[index]}-01`));
		const total = data.costs.reduce((sum, cost) => sum + costIn(cost, index + 1), 0);
		sheet.computed(`${column}${totalRow}`, total);
	});
	data.costs.forEach((cost, costIndex) => {
		const row = 5 + costIndex;
		sheet
			.typed(`A${row}`, cost.description)
			.typed(`B${row}`, cost.category)
			.typed(`C${row}`, cost.standard);
		MONTH_COLUMNS.forEach((column, index) => {
			const typed = cost.typed[index + 1];
			if (typed !== undefined) sheet.typed(`${column}${row}`, typed);
			else sheet.computed(`${column}${row}`, cost.standard ?? "");
		});
	});
	return sheet.typed(`A${totalRow}`, "TOTAL DO MÊS").grid();
}

const isNoPartner = (name: string | null) => name === null || name === "Sem parceiro";

/** One receipt with what the sheet looks up on its appointment. */
interface Cash {
	date: IsoDate;
	amount: number;
	tax: number;
	partner: string | null;
	commission: number;
}

function cashRows(data: ExampleData): Cash[] {
	return data.receipts.flatMap((receipt) => {
		const owner = data.appointments.find((each) => each.id === receipt.appointmentId);
		if (!owner || receipt.amount === null) return [];
		const partner = isNoPartner(owner.partner) ? null : owner.partner;
		const rate = data.partners.find((each) => each.name === partner)?.rate ?? 0;
		return [
			{
				date: receipt.date,
				amount: receipt.amount,
				tax: owner.invoice === "Sim" ? receipt.amount * data.taxRate : 0,
				partner,
				commission: receipt.amount * rate,
			},
		];
	});
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** The columns B..P of one summary row, over the months given. */
function summaryColumns(data: ExampleData, months: string[]): Record<string, number> {
	const inMonths = (date: IsoDate) => months.includes(monthOf(date));
	const billed = data.appointments.filter((row) => inMonths(row.date));
	const cash = cashRows(data).filter((row) => inMonths(row.date));
	const receivedFor = (id: string) =>
		sum(
			data.receipts
				.filter((row) => row.appointmentId === id)
				.map((row) => row.amount ?? 0),
		);
	const partnerColumns = data.partners.map(
		(partner) =>
			sum(
				cash.filter((row) => row.partner === partner.name).map((row) => row.commission),
			) +
			sum(
				billed
					.filter((row) => row.partner === partner.name)
					.map((row) => row.material ?? 0),
			),
	);
	const material = sum(billed.map((row) => row.material ?? 0));
	const profit =
		sum(cash.map((row) => row.amount - row.tax - row.commission)) - material;
	const fixed = sum(
		months.flatMap((month) =>
			data.costs.map((cost) => costIn(cost, Number(month.slice(5)))),
		),
	);
	const charged = billed.filter((row) => row.amount !== null);
	return {
		B: sum(charged.map((row) => row.amount as number)),
		C: sum(cash.map((row) => row.amount)),
		D: sum(charged.map((row) => (row.amount as number) - receivedFor(row.id))),
		E: sum(cash.map((row) => row.tax)),
		...Object.fromEntries(
			partnerColumns.map((owed, index) => [["F", "G"][index], owed]),
		),
		K: material,
		L: sum(partnerColumns),
		M: profit,
		N: fixed,
		O: profit - fixed,
		P: billed.length,
	};
}

function summarySheet(data: ExampleData): SheetGrid {
	const sheet = new SheetDraft("Resumo Mensal").titles(3, {
		A: "Mês",
		B: "Faturamento (R$)",
		C: "Recebido (R$)",
		D: "Em Aberto (R$)",
		E: "Imposto NF (R$)",
		K: "Material Repassado (R$)",
		L: "Repasse Total (R$)",
		M: "Lucro antes dos Custos Fixos (R$)",
		N: "Custos Fixos (R$)",
		O: "Lucro Líquido (R$)",
		P: "Atendimentos",
	});
	data.partners.forEach((partner, index) => {
		sheet.computed(`${["F", "G"][index]}3`, partner.name);
	});
	const months = monthsOfYear(data.year);
	const fill = (row: number, over: string[]) => {
		for (const [column, value] of Object.entries(summaryColumns(data, over))) {
			sheet.computed(`${column}${row}`, value);
		}
	};
	months.forEach((month, index) => {
		sheet.computed(`A${4 + index}`, excelSerial(`${month}-01`));
		fill(4 + index, [month]);
	});
	fill(16, months);
	return sheet.typed("A16", "TOTAL DO ANO").grid();
}

function partnerReportSheet(data: ExampleData): SheetGrid {
	const { month, partner } = data.reportSelection;
	const selected = monthsOfYear(data.year)[month - 1] as string;
	const commission = sum(
		cashRows(data)
			.filter((row) => monthOf(row.date) === selected && row.partner === partner)
			.map((row) => row.commission),
	);
	const material = sum(
		data.appointments
			.filter((row) => monthOf(row.date) === selected && row.partner === partner)
			.map((row) => row.material ?? 0),
	);
	return new SheetDraft("Relatório Parceiro")
		.typed("C4", excelSerial(`${selected}-01`))
		.typed("C5", partner)
		.computed("C7", commission)
		.computed("C8", material)
		.computed("C9", commission + material)
		.grid();
}

/** The seven sheets, in the order the workbook has them. */
export function exampleSheets(data: ExampleData): SheetGrid[] {
	return [
		parametersSheet(data),
		appointmentsSheet(data),
		receiptsSheet(data),
		fixedCostsSheet(data),
		summarySheet(data),
		partnerReportSheet(data),
		followUpsSheet(data),
	];
}
