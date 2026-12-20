/** Money is always an integer number of cents. Rates are basis points (40% = 4000). */
export type Cents = number;
export type BasisPoints = number;

export function assertCents(value: number, label = "amount"): Cents {
	if (!Number.isSafeInteger(value)) {
		throw new RangeError(
			`${label} must be an integer number of cents, got ${String(value)}`,
		);
	}
	return value;
}

/** The largest single amount the app accepts: R$ 10.000.000,00. */
export const MAX_MONEY_CENTS: Cents = 1_000_000_000;

/** Applies a rate to an amount, rounding half away from zero to the cent. */
export function applyRate(amount: Cents, rate: BasisPoints): Cents {
	const raw = (amount * rate) / 10_000;
	return raw < 0 ? -Math.round(-raw) : Math.round(raw);
}

export function sumCents(values: Iterable<Cents>): Cents {
	let total = 0;
	for (const value of values) total += value;
	return total;
}

const brl = new Intl.NumberFormat("pt-BR", {
	style: "currency",
	currency: "BRL",
});

export function formatBRL(amount: Cents): string {
	return brl.format(amount / 100);
}

/** Dots every three digits and no comma: "1.234", "12.345.678". */
const THOUSANDS_ONLY = /^-?[1-9]\d{0,2}(\.\d{3})+$/;

/**
 * Parses user input such as "1.234,56", "1234.56" or "R$ 250" into cents.
 *
 * With a comma, dots are thousands separators. Without one, a dot followed by
 * exactly three digits is a thousands separator too ("1.234" is R$ 1.234,00, as
 * a Brazilian keyboard types it); any other dot is the decimal point ("12.5",
 * "1234.56").
 */
export function parseBRL(input: string): Cents | null {
	const cleaned = input.replace(/[R$\s]/g, "");
	if (cleaned === "") return null;
	const dotsAreThousands = cleaned.includes(",") || THOUSANDS_ONLY.test(cleaned);
	const normalized = dotsAreThousands
		? cleaned.replace(/\./g, "").replace(",", ".")
		: cleaned;
	if (!/^-?\d+(\.\d{1,2})?$/.test(normalized)) return null;
	return Math.round(Number(normalized) * 100);
}

/**
 * Cents typed in a money field of a form, or null when it is empty or not an
 * amount. Takes whatever `FormData.get` gives.
 *
 * Example: `readMoney(form.get("amount"))` → `25000` for "250,00".
 */
export function readMoney(value: unknown): Cents | null {
	return typeof value === "string" ? parseBRL(value) : null;
}

/**
 * Money without the currency symbol, for tables whose caption already says
 * "valores em R$".
 *
 * Example: `formatAmount(123456)` → `"1.234,56"`; `formatAmount(-500)` → `"-5,00"`.
 */
export function formatAmount(amount: Cents): string {
	return formatBRL(amount).replace(/[R$\s]/g, "");
}

/** Cents as the text a money field shows, without the currency: 123456 → "1.234,56". */
export function moneyInputValue(amount: Cents): string {
	return formatAmount(amount);
}

export function formatPercent(rate: BasisPoints): string {
	return `${(rate / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
}

/** Parses user input such as "40", "6,5" or "12.25%" into basis points. */
export function parsePercent(input: string): BasisPoints | null {
	const cleaned = input.replace(/[%\s]/g, "").replace(",", ".");
	if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
	return Math.round(Number(cleaned) * 100);
}

/** Basis points as the text a percent field shows: 650 → "6,5". */
export function percentInputValue(rate: BasisPoints): string {
	return String(rate / 100).replace(".", ",");
}
