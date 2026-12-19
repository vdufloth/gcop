import { shortMonthYear } from "../../../components/month-labels.ts";
import { formatMonth, type YearMonth } from "../../../core/domain/dates.ts";
import { type FixedCostCell, isActiveIn } from "../../../core/domain/fixed-cost.ts";
import { formatBRL } from "../../../core/domain/money.ts";
import type {
	FixedCostRow,
	FixedCostYear,
} from "../../../core/use-cases/fixed-costs.ts";

type Period = Pick<FixedCostRow, "activeFrom" | "activeUntil">;

/**
 * The active period of an item in a few words.
 *
 * Example: `periodText({ activeFrom: "2027-03", activeUntil: null })` → `"desde mar/27"`.
 */
export function periodText({ activeFrom, activeUntil }: Period): string {
	if (activeFrom !== null && activeUntil !== null) {
		return `${shortMonthYear(activeFrom)} a ${shortMonthYear(activeUntil)}`;
	}
	if (activeFrom !== null) return `desde ${shortMonthYear(activeFrom)}`;
	if (activeUntil !== null) return `até ${shortMonthYear(activeUntil)}`;
	return "sem data de início ou fim";
}

/** How a month amount is read out: the amount and where it comes from. */
export function cellLabel(cell: FixedCostCell): string {
	if (cell.source === "none") return "não conta";
	const origin = cell.source === "override" ? "valor digitado" : "valor padrão";
	return `${formatBRL(cell.amountCents)}, ${origin}`;
}

/**
 * What the month would count without a typed amount, as the hint under the
 * month amount field.
 *
 * Example: an item of 2.500,00 inside its period → `"Valor padrão: R$ 2.500,00.
 * Deixe vazio para usar o padrão."`.
 */
export function standardHint(
	item: Period & Pick<FixedCostRow, "defaultCents">,
	month: YearMonth,
): string {
	if (item.defaultCents === null) {
		return "Este item não tem valor padrão. Deixe vazio para não contar neste mês.";
	}
	if (!isActiveIn(item, month)) {
		return `Fora do período do item (${periodText(item)}): deixe vazio para não contar em ${formatMonth(month)}.`;
	}
	return `Valor padrão: ${formatBRL(item.defaultCents)}. Deixe vazio para usar o padrão.`;
}

/**
 * The month the phone layout shows: the one picked, else the one in the
 * address, else the current month, else January — whichever is in the year.
 *
 * Example: `monthToShow(year2027, null, "2027-05")` → `"2027-05"`.
 */
export function monthToShow(
	year: Pick<FixedCostYear, "months" | "currentMonth">,
	picked: YearMonth | null,
	asked: YearMonth | undefined,
): YearMonth {
	const candidates = [picked, asked, year.currentMonth];
	const found = candidates.find((month) => month && year.months.includes(month));
	return found ?? (year.months[0] as YearMonth);
}
