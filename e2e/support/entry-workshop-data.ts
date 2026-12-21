/*
 * Invented records seeded into the workshops of the entry, receipt and
 * contract specs, in months no test writes to (the tests that change data work
 * in March 2027, "today"). The specs read these months and compare the lists
 * and totals with figures worked out from this file. Money in integer cents.
 */

export interface SeededReceipt {
	date: string;
	amount: number;
	method: "Pix" | "Dinheiro" | null;
	notes?: string;
}

export interface SeededEntry {
	kind: "appointment" | "contract";
	date: string;
	/** Patient of an appointment; a contract is billed to "Prefeitura Exemplo". */
	patient?: string;
	description?: string;
	procedure?: "Limpeza" | "Restauração";
	partner: "A" | "B" | null;
	invoice: boolean;
	amount: number;
	receipts: SeededReceipt[];
}

export const FILTER_PATIENTS = ["Paciente Filtro Um", "Paciente Filtro Dois"];

/** The month of the entry-list spec: one entry of each status, kind and partner. */
export const FILTER_MONTH = "2026-05";

export const FILTER_ENTRIES: SeededEntry[] = [
	// Pago.
	{
		kind: "appointment",
		date: "2026-05-04",
		patient: "Paciente Filtro Um",
		procedure: "Limpeza",
		partner: "A",
		invoice: false,
		amount: 30000,
		receipts: [{ date: "2026-05-04", amount: 30000, method: "Pix" }],
	},
	// Parcial: R$ 120,00 still open.
	{
		kind: "appointment",
		date: "2026-05-11",
		patient: "Paciente Filtro Dois",
		procedure: "Restauração",
		partner: "B",
		invoice: false,
		amount: 20000,
		receipts: [{ date: "2026-05-11", amount: 8000, method: "Dinheiro" }],
	},
	// Em aberto.
	{
		kind: "contract",
		date: "2026-05-18",
		description: "Horas de maio",
		partner: null,
		invoice: true,
		amount: 100000,
		receipts: [],
	},
	// Pago, R$ 30,00 beyond the amount.
	{
		kind: "appointment",
		date: "2026-05-25",
		patient: "Paciente Filtro Um",
		procedure: "Limpeza",
		partner: "A",
		invoice: false,
		amount: 10000,
		receipts: [{ date: "2026-05-25", amount: 13000, method: "Pix" }],
	},
];

export const CASH_PATIENTS = ["Paciente Caixa Um", "Paciente Caixa Dois"];

/** The month of the receipt-list spec. */
export const CASH_MONTH = "2026-06";

export const CASH_ENTRIES: SeededEntry[] = [
	// Two receipts whose tax (6%) rounds: 12,003 → 12,00 and 17,997 → 18,00.
	{
		kind: "appointment",
		date: "2026-06-05",
		patient: "Paciente Caixa Um",
		procedure: "Limpeza",
		partner: "A",
		invoice: true,
		amount: 50000,
		receipts: [
			{ date: "2026-06-05", amount: 20005, method: "Pix" },
			{ date: "2026-06-20", amount: 29995, method: "Dinheiro" },
		],
	},
	{
		kind: "appointment",
		date: "2026-06-10",
		patient: "Paciente Caixa Dois",
		procedure: "Restauração",
		partner: "B",
		invoice: false,
		amount: 10000,
		receipts: [{ date: "2026-06-10", amount: 10000, method: "Pix" }],
	},
	// Without partner and without payment method: 6% of 333,33 is 19,9998 → 20,00.
	{
		kind: "contract",
		date: "2026-06-15",
		description: "Horas de junho",
		partner: null,
		invoice: true,
		amount: 100000,
		receipts: [{ date: "2026-06-15", amount: 33333, method: null }],
	},
];

/** A payer with more entries than its card shows at first (five). */
export const BUSY_PAYER = "Pagador Movimentado";
export const BUSY_PAYER_MONTHS = [
	"2026-01",
	"2026-02",
	"2026-03",
	"2026-04",
	"2026-05",
	"2026-06",
];

/**
 * A month with more rows than a list shows at first (50), in the entry and
 * receipt workshops: every entry paid by one receipt in the same month, so
 * nothing is left open. No test writes to it.
 */
export const LONG_MONTH = "2026-09";
export const LONG_PATIENTS = ["Paciente Lista Longa"];
export const LONG_ENTRIES: SeededEntry[] = Array.from({ length: 60 }, (_, index) => {
	const date = `${LONG_MONTH}-${String(1 + (index % 28)).padStart(2, "0")}`;
	const amount = 10000 + index * 100;
	return {
		kind: "appointment",
		date,
		patient: "Paciente Lista Longa",
		procedure: "Limpeza",
		partner: null,
		invoice: false,
		amount,
		receipts: [{ date, amount, method: "Pix" }],
	};
});

/**
 * A month of the widest rows the tables must hold without cutting anything:
 * a long name, amounts in the hundreds of thousands, an overpaid entry and a
 * receipt with long notes. In the entry and receipt workshops; no test writes
 * to it.
 */
export const WIDE_MONTH = "2026-10";
export const WIDE_PATIENT = "Paciente Com Um Nome Bem Comprido Para Conferir Exemplo";
export const WIDE_PATIENTS = [WIDE_PATIENT];
export const WIDE_ENTRIES: SeededEntry[] = [
	{
		kind: "appointment",
		date: "2026-10-05",
		patient: WIDE_PATIENT,
		procedure: "Restauração",
		partner: "A",
		invoice: true,
		amount: 12345678,
		receipts: [
			{
				date: "2026-10-05",
				amount: 12345679,
				method: "Dinheiro",
				notes:
					"Pagou em duas vezes no mesmo dia, uma parte em espécie e outra com troco devolvido depois da consulta.",
			},
		],
	},
	{
		kind: "appointment",
		date: "2026-10-06",
		patient: WIDE_PATIENT,
		procedure: "Restauração",
		partner: "B",
		invoice: true,
		amount: 98765432,
		receipts: [{ date: "2026-10-06", amount: 12345678, method: "Pix" }],
	},
];
