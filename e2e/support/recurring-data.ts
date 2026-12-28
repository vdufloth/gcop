import type { TestInfo } from "@playwright/test";
import { WORKSHOPS, type Workshop } from "./workshops.ts";

/*
 * Invented data of the workshops "oficina-recorrencias" and "oficina-despesas",
 * shared by their seeds and their specs.
 */

/**
 * "Gerar até" writes for every recurring expense of the clinic, so each
 * repetition of the spec that may run at the same time gets a clinic.
 */
export const RECURRING_CLINICS: Workshop[] = [
	WORKSHOPS.recurring,
	{ slug: "oficina-recorrencias-2", name: "Oficina Recorrências 2" },
	{ slug: "oficina-recorrencias-3", name: "Oficina Recorrências 3" },
];

/** The clinic of this repetition of the spec. */
export function recurringClinicOf(testInfo: TestInfo): Workshop {
	return RECURRING_CLINICS[
		testInfo.repeatEachIndex % RECURRING_CLINICS.length
	] as Workshop;
}

/** An appointment of a month ahead, paid for more than its price. */
export const PAID_AHEAD = {
	date: "2027-05-12",
	amount: 10_000,
	paidOn: "2027-03-02",
	paid: 12_500,
};

/**
 * Expenses of R$ 0,00, as recorded before the app refused them: one for each
 * repetition of the spec that may run at the same time.
 */
export const ZERO_EXPENSES = ["Doação Um", "Doação Dois", "Doação Três"];
export const ZERO_EXPENSES_MONTH = "2026-08";
