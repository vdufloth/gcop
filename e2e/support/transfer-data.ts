import type { TestInfo } from "@playwright/test";

/*
 * What the workshop "oficina-repasses" holds: partners whose transfer nobody
 * paid, one per test that writes, and one with a statement of three pages.
 */

export const PAY_MONTH = "2027-02";
/** Each partner's commission of `PAY_MONTH`: 40% of R$ 1.131,73, rounded. */
export const PAY_TOTAL = 45_269;
export const PAY_RECEIVED = 113_173;

/** As many as tests × projects × repetitions; a retry takes another one. */
export const PAYEES: string[] = Array.from(
	{ length: 24 },
	(_, at) => `Parceira P${at + 10}`,
);

/** The partner that only this run of the test touches; `test` tells the tests apart. */
export function payeeOf(testInfo: TestInfo, test: number): string {
	const phone = testInfo.project.name.includes("phone") ? 1 : 0;
	const { repeatEachIndex, retry } = testInfo;
	const at = test + 2 * (phone + 2 * (repeatEachIndex + 3 * retry));
	const name = PAYEES[at];
	if (!name) throw new Error(`No partner for run ${at}: PAYEES has ${PAYEES.length}.`);
	return name;
}

/** The partner of the long statement, read-only: its month and how many lines it has. */
export const LONG_STATEMENT = {
	partner: "Parceira Extrato",
	month: "2027-01",
	lines: 40,
	received: 10_000,
	commission: 4000,
	material: 500,
};

/**
 * A month whose Resumo takes more than one page on paper: an appointment of
 * each of these procedures and an expense of each of these categories.
 */
export const LONG_MONTH = {
	month: "2026-10",
	procedures: Array.from({ length: 6 }, (_, at) => `Procedimento Longo ${at + 1}`),
	categories: Array.from({ length: 30 }, (_, at) => `Categoria Longa ${at + 10}`),
	amount: 10_000,
};
