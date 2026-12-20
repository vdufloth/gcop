import { shortMonthYear } from "../../../components/month-labels.ts";
import { addMonths, formatMonth, type YearMonth } from "../../../core/domain/dates.ts";
import { type FixedCostCell, isActiveIn } from "../../../core/domain/fixed-cost.ts";
import { formatBRL } from "../../../core/domain/money.ts";
import { counted } from "../../../core/domain/text.ts";
import type {
	FixedCostChangeOutcome,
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

/**
 * The line under an item's name: category, period and standard amount. Two
 * rows of the same name (an item split by a change of amount) are told apart
 * by it.
 *
 * Example: `itemDetail(rent)` → `"Imóvel · jan/26 a mar/27 · padrão R$ 2.500,00"`.
 */
export function itemDetail(
	item: Period & Pick<FixedCostRow, "category" | "defaultCents">,
): string {
	const standard =
		item.defaultCents === null
			? "sem valor padrão"
			: `padrão ${formatBRL(item.defaultCents)}`;
	return [item.category, periodText(item), standard].filter(Boolean).join(" · ");
}

/**
 * Whether the item's period reaches any month of the year: it could count
 * there, even if nothing does yet.
 *
 * Example: `periodReaches({ activeFrom: "2027-11", activeUntil: null }, months2027)` → `true`.
 */
export function periodReaches(item: Period, months: YearMonth[]): boolean {
	return months.some((month) => isActiveIn(item, month));
}

/**
 * The months "Encerrar" offers: from the month after the item's first to the
 * item's own last month (an ended item is never extended), and which one the
 * field opens on. Null when there is no month left to choose.
 *
 * Example: `endChoices({ activeFrom: "2027-01", activeUntil: null }, "2027-03",
 * range)` → `{ min: "2027-02", max: range.last, start: "2027-03" }`.
 */
export function endChoices(
	item: Period,
	currentMonth: YearMonth,
	range: { first: YearMonth; last: YearMonth },
): { min: YearMonth; max: YearMonth; start: YearMonth } | null {
	const min = addMonths(item.activeFrom ?? range.first, 1);
	const max = item.activeUntil ?? range.last;
	if (min > max) return null;
	const start = currentMonth < min ? min : currentMonth > max ? max : currentMonth;
	return { min, max, start };
}

/**
 * What a change does to months already past, as the confirmation says it.
 *
 * Example: `pastChangeText({ pastMonths: 3, pastTypedAmounts: 1 })` → `"Isto
 * muda 3 meses já passados: o Resumo desses meses muda junto. 1 valor digitado
 * em mês já passado será apagado."`.
 */
export function pastChangeText(
	past: Pick<
		Extract<FixedCostChangeOutcome, { status: "confirm" }>,
		"pastMonths" | "pastTypedAmounts"
	>,
): string {
	const typed = past.pastTypedAmounts;
	const erased =
		typed === 1
			? "1 valor digitado em mês já passado será apagado."
			: `${typed} valores digitados em meses já passados serão apagados.`;
	if (past.pastMonths === 0) return erased;
	const months = counted(past.pastMonths, "mês já passado", "meses já passados");
	const resumo =
		past.pastMonths === 1
			? "o Resumo desse mês muda junto"
			: "o Resumo desses meses muda junto";
	return `Isto muda ${months}: ${resumo}.${typed === 0 ? "" : ` ${erased}`}`;
}
