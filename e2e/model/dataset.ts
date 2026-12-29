/*
 * The invented data of the clinic "exemplo", the one the specs only read.
 * The seed (e2e/server/seed) writes exactly this through the real use cases,
 * and the calculator (calculator.ts) derives every expected figure from it
 * without importing any app code. Money is in integer cents, rates in basis
 * points (40% = 4000), dates are ISO text.
 *
 * "Today" is 15/03/2027 (SUITE_NOW): January to March are realized, April
 * onwards is forecast.
 */

export const TODAY = "2027-03-15";
export const CURRENT_MONTH = "2027-03";
export const CURRENT_YEAR = 2027;
export const TAX_RATE_BPS = 600;
export const FOLLOW_UP_ALERT_DAYS = 15;

export const CLINIC = { slug: "exemplo", name: "Clínica Exemplo" };
export const OTHER_CLINIC = { slug: "outra", name: "Clínica Outra" };

export type PartnerKey = "A" | "B" | "C";
export type PatientKey = "teste1" | "teste2" | "dois" | "inativo" | "agata";

export interface ModelPartner {
	key: PartnerKey;
	name: string;
	rateBps: number;
	/** Parceira C is deactivated after her March appointment: inactive with movement. */
	active: boolean;
}

export const PARTNERS: ModelPartner[] = [
	{ key: "A", name: "Parceira A", rateBps: 4000, active: true },
	{ key: "B", name: "Parceira B", rateBps: 2500, active: true },
	{ key: "C", name: "Parceira C", rateBps: 3000, active: false },
];

export const PROCEDURES = ["Limpeza", "Restauração"];
export const PAYMENT_METHODS = ["Pix", "Dinheiro"];
export const PAYER = "Prefeitura Exemplo";

export interface ModelPatient {
	key: PatientKey;
	name: string;
	birthDate?: string;
	guardianName?: string;
	/** Digits only. A mobile number has a WhatsApp link; a landline has none. */
	guardianPhone?: string;
	active: boolean;
}

export const PATIENTS: ModelPatient[] = [
	{
		key: "teste1",
		name: "Paciente Teste",
		guardianName: "Responsável Um",
		guardianPhone: "11987654321",
		active: true,
	},
	// Homonym of the first one: told apart by the birth date.
	{ key: "teste2", name: "Paciente Teste", birthDate: "2020-05-17", active: true },
	{
		key: "dois",
		name: "Paciente Dois",
		guardianName: "Responsável Dois",
		guardianPhone: "1133334444",
		active: true,
	},
	{ key: "inativo", name: "Paciente Inativo", active: false },
	{ key: "agata", name: "Ágata Exemplo", active: true },
];

/** What a receipt froze when it was registered. */
export interface ReceiptTerms {
	partner: PartnerKey | null;
	commissionBps: number;
	invoice: boolean;
}

export interface ModelReceipt {
	date: string;
	amount: number;
	method: string | null;
	terms: ReceiptTerms;
}

export interface ModelAppointment {
	key: string;
	date: string;
	patient: PatientKey;
	procedure?: string | null;
	/** The partner, invoice flag and commission the appointment was created with. */
	partner: PartnerKey | null;
	invoice: boolean;
	/** Commission typed for this appointment; absent: the partner's rate. */
	typedCommissionBps?: number;
	amount: number;
	material: number;
	/** An edit made after the first receipt: the later receipts freeze these terms. */
	editAfterFirstReceipt?: { partner: PartnerKey; invoice: boolean };
	receipts: ModelReceipt[];
}

const A_INVOICED: ReceiptTerms = { partner: "A", commissionBps: 4000, invoice: true };
const B_PLAIN: ReceiptTerms = { partner: "B", commissionBps: 2500, invoice: false };
const NOBODY_INVOICED: ReceiptTerms = {
	partner: null,
	commissionBps: 0,
	invoice: true,
};

export const APPOINTMENTS: ModelAppointment[] = [
	// Old and still partly open: heads the open-appointments list.
	{
		key: "oldOpen",
		date: "2026-11-10",
		patient: "dois",
		procedure: "Restauração",
		partner: "B",
		invoice: false,
		amount: 15000,
		material: 0,
		receipts: [{ date: "2026-11-10", amount: 5000, method: "Pix", terms: B_PLAIN }],
	},
	// Billed last year, paid in January: the money counts in 2027, the appointment in 2026.
	{
		key: "lastYear",
		date: "2026-12-20",
		patient: "teste1",
		procedure: "Limpeza",
		partner: "A",
		invoice: true,
		amount: 20000,
		material: 700,
		receipts: [
			{ date: "2027-01-05", amount: 20000, method: "Dinheiro", terms: A_INVOICED },
		],
	},
	// Paid in two months. R$ 150,09 makes tax (9,0054) and commission (60,036) round.
	{
		key: "twoMonths",
		date: "2027-01-12",
		patient: "teste1",
		procedure: "Limpeza",
		partner: "A",
		invoice: true,
		amount: 40009,
		material: 5000,
		receipts: [
			{ date: "2027-01-12", amount: 15009, method: "Pix", terms: A_INVOICED },
			{ date: "2027-02-10", amount: 25000, method: "Dinheiro", terms: A_INVOICED },
		],
	},
	// Overpaid by R$ 16,67, in the month after the appointment.
	{
		key: "overpaid",
		date: "2027-01-20",
		patient: "dois",
		procedure: "Restauração",
		partner: "B",
		invoice: false,
		amount: 33333,
		material: 0,
		receipts: [{ date: "2027-02-02", amount: 35000, method: "Pix", terms: B_PLAIN }],
	},
	// Moves from Parceira A (with invoice) to Parceira B (without) after the
	// first receipt: each receipt keeps its own terms, the material follows B.
	{
		key: "movedPartner",
		date: "2027-02-12",
		patient: "teste1",
		procedure: "Limpeza",
		partner: "A",
		invoice: true,
		amount: 12345,
		material: 1234,
		editAfterFirstReceipt: { partner: "B", invoice: false },
		receipts: [
			{ date: "2027-02-12", amount: 6173, method: "Pix", terms: A_INVOICED },
			{ date: "2027-03-10", amount: 6172, method: "Dinheiro", terms: B_PLAIN },
		],
	},
	// Material without partner ("Sem parceiro"), nothing received.
	{
		key: "noPartner",
		date: "2027-03-01",
		patient: "teste2",
		procedure: null,
		partner: null,
		invoice: false,
		amount: 77777,
		material: 1000,
		receipts: [],
	},
	// Parceira C is inactive but has this movement in March.
	{
		key: "inactivePartner",
		date: "2027-03-02",
		patient: "dois",
		procedure: "Limpeza",
		partner: "C",
		invoice: false,
		amount: 30000,
		material: 0,
		receipts: [
			{
				date: "2027-03-02",
				amount: 30000,
				method: "Pix",
				terms: { partner: "C", commissionBps: 3000, invoice: false },
			},
		],
	},
	// Commission typed as 0% for this appointment.
	{
		key: "zeroCommission",
		date: "2027-03-03",
		patient: "teste1",
		procedure: "Limpeza",
		partner: "A",
		invoice: false,
		typedCommissionBps: 0,
		amount: 10000,
		material: 0,
		receipts: [
			{
				date: "2027-03-03",
				amount: 10000,
				method: "Pix",
				terms: { partner: "A", commissionBps: 0, invoice: false },
			},
		],
	},
	// Dated in a month that has not come yet: a forecast month with revenue.
	{
		key: "nextMonth",
		date: "2027-04-05",
		patient: "dois",
		procedure: "Restauração",
		partner: "B",
		invoice: false,
		amount: 50000,
		material: 0,
		receipts: [],
	},
];

/**
 * Other revenue: what the payer (`PAYER`) pays outside any appointment. With
 * `date` it arrived; without, it is still expected and counts nowhere.
 */
export interface ModelRevenue {
	key: string;
	description: string;
	date: string | null;
	expected: string | null;
	amount: number;
	method: string | null;
	terms: ReceiptTerms;
}

export const OTHER_REVENUES: ModelRevenue[] = [
	// Without partner and without payment method.
	{
		key: "hoursFebruary",
		description: "Horas de fevereiro",
		date: "2027-02-28",
		expected: null,
		amount: 100000,
		method: null,
		terms: NOBODY_INVOICED,
	},
	// Expected in February, arrived in March: it counts in March.
	{
		key: "hoursLate",
		description: "Horas extras de fevereiro",
		date: "2027-03-10",
		expected: "2027-02-20",
		amount: 50000,
		method: "Pix",
		terms: NOBODY_INVOICED,
	},
	{
		key: "hoursMarch",
		description: "Horas de março",
		date: "2027-03-09",
		expected: null,
		amount: 150000,
		method: "Pix",
		terms: A_INVOICED,
	},
	// Still expected: one is late, the other is for next month.
	{
		key: "hoursOverdue",
		description: "Saldo de fevereiro",
		date: null,
		expected: "2027-03-03",
		amount: 50000,
		method: null,
		terms: NOBODY_INVOICED,
	},
	{
		key: "hoursApril",
		description: "Horas de abril",
		date: null,
		expected: "2027-04-10",
		amount: 120000,
		method: null,
		terms: A_INVOICED,
	},
];

/** An invoice ("nota fiscal") issued for an appointment or for other revenue. */
export interface ModelInvoice {
	/** The key of the appointment or of the other revenue. */
	of: string;
	issued: string;
	amount: number;
	number: string | null;
}

export const INVOICES: ModelInvoice[] = [
	// Issued in December, before the money (January): its tax falls due in January.
	{ of: "lastYear", issued: "2026-12-30", amount: 20000, number: null },
	// Only part of the R$ 400,09: R$ 100,00 are still to be invoiced.
	{ of: "twoMonths", issued: "2027-01-12", amount: 30009, number: "101" },
	// Received in February, invoiced in March; and the other way around.
	{ of: "hoursFebruary", issued: "2027-03-01", amount: 100000, number: "103" },
	{ of: "hoursLate", issued: "2027-02-20", amount: 50000, number: "102" },
	// Two invoices for the same revenue, not covering it.
	{ of: "hoursMarch", issued: "2027-03-09", amount: 60033, number: null },
	{ of: "hoursMarch", issued: "2027-03-12", amount: 40000, number: null },
];

/**
 * The groups of the default chart of accounts the dataset uses, with their
 * kind: "result" counts in the Resumo's profit, "cash_only" only in the cash
 * flow. Category → group, as the default chart has them.
 */
export const EXPENSE_CATEGORIES: Record<
	string,
	{ group: string; kind: "result" | "cash_only" }
> = {
	"Aluguel e condomínio": { group: "Ocupação", kind: "result" },
	"Internet e telefone": { group: "Ocupação", kind: "result" },
	"Limpeza e manutenção": { group: "Ocupação", kind: "result" },
	"Materiais e insumos": { group: "Operação clínica", kind: "result" },
	Contabilidade: { group: "Administrativo", kind: "result" },
	"Impostos sobre a receita": { group: "Impostos", kind: "cash_only" },
};

/** The groups in the order the chart lists them. */
export const EXPENSE_GROUP_ORDER = [
	"Pessoal",
	"Ocupação",
	"Operação clínica",
	"Administrativo",
	"Marketing",
	"Impostos",
	"Investimentos e retiradas",
];

/**
 * A recurring expense: one expense a month from `from` (to `until`, or to
 * December of next year: 2028), due on `dueDay` (the last day of a shorter
 * month). Months up to `paidThrough` are paid on their due date; `changed`
 * holds a month edited on its own ("só este mês").
 */
export interface ModelExpenseSeries {
	key: string;
	description: string;
	category: string;
	amount: number;
	dueDay: number;
	from: string;
	until: string | null;
	paidThrough: string | null;
	changed: Record<string, number>;
}

export const EXPENSE_SERIES: ModelExpenseSeries[] = [
	{
		key: "rent",
		description: "Aluguel Exemplo",
		category: "Aluguel e condomínio",
		amount: 250000,
		dueDay: 10,
		from: "2026-01",
		until: null,
		paidThrough: "2027-02",
		changed: { "2027-02": 265000 },
	},
	{
		key: "internet",
		description: "Internet",
		category: "Internet e telefone",
		amount: 12000,
		dueDay: 31,
		from: "2026-01",
		until: null,
		paidThrough: "2027-01",
		changed: {},
	},
	// Ended: its last month is January 2027.
	{
		key: "insurance",
		description: "Seguro",
		category: "Limpeza e manutenção",
		amount: 8000,
		dueDay: 5,
		from: "2026-06",
		until: "2027-01",
		paidThrough: "2027-01",
		changed: {},
	},
];

/** A one-off expense. `paid` null: still to pay. */
export interface ModelExpense {
	key: string;
	description: string;
	category: string;
	amount: number;
	due: string;
	paid: string | null;
}

export const ONE_OFF_EXPENSES: ModelExpense[] = [
	{
		key: "accountantJan",
		description: "Contadora",
		category: "Contabilidade",
		amount: 45000,
		due: "2027-01-20",
		paid: "2027-01-22",
	},
	// Due in March, not paid yet (today is the 15th): "a pagar".
	{
		key: "accountantMar",
		description: "Contadora",
		category: "Contabilidade",
		amount: 48050,
		due: "2027-03-20",
		paid: null,
	},
	// Due in March, not paid: overdue.
	{
		key: "gloves",
		description: "Luvas",
		category: "Materiais e insumos",
		amount: 8000,
		due: "2027-03-05",
		paid: null,
	},
	// Due in February, paid in March: the Resumo counts February, the cash flow March.
	{
		key: "repair",
		description: "Conserto",
		category: "Limpeza e manutenção",
		amount: 15000,
		due: "2027-02-25",
		paid: "2027-03-02",
	},
	// The tax paid by hand: only in the cash flow (the Resumo computes its own tax).
	{
		key: "taxGuide",
		description: "Guia do Simples",
		category: "Impostos sobre a receita",
		amount: 30000,
		due: "2027-02-20",
		paid: "2027-02-20",
	},
];

/** Day of the month after in which a transfer falls due (the clinic's setting). */
export const TRANSFER_DUE_DAY = 10;

export interface ModelTransferPayment {
	partner: PartnerKey;
	/** The month of the transfer, not of the payment. */
	month: string;
	paid: string;
	amount: number;
}

/**
 * Transfers paid: the older ones whole, but December's, in the year after and
 * R$ 2,00 short; in February one short by R$ 40,00 and Parceira B's not paid; one of March paid
 * R$ 5,00 beyond, before the month is over.
 */
export const TRANSFER_PAYMENTS: ModelTransferPayment[] = [
	{ partner: "B", month: "2026-11", paid: "2026-12-10", amount: 1250 },
	{ partner: "A", month: "2026-12", paid: "2027-01-10", amount: 500 },
	{ partner: "A", month: "2027-01", paid: "2027-02-10", amount: 19_004 },
	{ partner: "A", month: "2027-02", paid: "2027-03-10", amount: 8469 },
	{ partner: "C", month: "2027-03", paid: "2027-03-12", amount: 9500 },
];

export type FollowUpStatus = "unscheduled" | "scheduled" | "attended" | "dropped";

export interface ModelFollowUp {
	key: string;
	patient: PatientKey;
	/** The appointment the follow-up was created from, if any. */
	appointment?: string;
	dueDate: string | null;
	status: FollowUpStatus;
	notes?: string;
}

export const FOLLOW_UPS: ModelFollowUp[] = [
	// Overdue: due before today.
	{
		key: "overdueInactive",
		patient: "inativo",
		dueDate: "2027-02-20",
		status: "unscheduled",
	},
	{
		key: "overdueMobile",
		patient: "teste1",
		dueDate: "2027-03-01",
		status: "unscheduled",
	},
	{
		key: "overdueHomonym",
		patient: "teste2",
		dueDate: "2027-03-02",
		status: "scheduled",
	},
	// Upcoming: today to today + 15 days (30/03), inclusive.
	{ key: "dueToday", patient: "dois", dueDate: "2027-03-15", status: "unscheduled" },
	{ key: "dueSoon", patient: "dois", dueDate: "2027-03-20", status: "scheduled" },
	{
		key: "lastAlertDay",
		patient: "teste1",
		dueDate: "2027-03-30",
		status: "unscheduled",
	},
	// Later: after the alert window.
	{
		key: "firstLaterDay",
		patient: "teste1",
		dueDate: "2027-03-31",
		status: "unscheduled",
	},
	{ key: "muchLater", patient: "dois", dueDate: "2027-09-15", status: "scheduled" },
	// Without a date.
	{ key: "undatedInactive", patient: "inativo", dueDate: null, status: "unscheduled" },
	{
		key: "undatedHomonym",
		patient: "teste2",
		dueDate: null,
		status: "unscheduled",
		notes: "Ligar para combinar o retorno.",
	},
	// Done: the date no longer matters.
	{
		key: "attendedFromAppointment",
		patient: "teste1",
		appointment: "twoMonths",
		dueDate: "2027-02-12",
		status: "attended",
	},
	{ key: "dropped", patient: "dois", dueDate: "2027-01-10", status: "dropped" },
];

/** What exists in the other clinic; none of it may show up in "exemplo". */
export const OTHER_CLINIC_DATA = {
	patient: "Paciente Da Outra",
	partner: "Parceira Da Outra",
	appointmentAmount: 98765,
};
