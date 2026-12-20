/*
 * Money and dates as the screens write them, formatted by hand (no Intl and no
 * app code), so a formatting bug in the app cannot hide behind the same bug
 * here.
 */

/** 123456 → "1.234,56"; negative with a leading "-". */
export function plain(cents: number): string {
	const abs = Math.abs(cents);
	const whole = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
	return `${cents < 0 ? "-" : ""}${whole},${String(abs % 100).padStart(2, "0")}`;
}

/** 123456 → "R$ 1.234,56"; -100 → "-R$ 1,00". */
export function brl(cents: number): string {
	return `${cents < 0 ? "-" : ""}R$ ${plain(Math.abs(cents))}`;
}

/** 4000 → "40%"; 625 → "6,25%". */
export function percent(bps: number): string {
	return `${String(bps / 100).replace(".", ",")}%`;
}

/** "2027-03-15" → "15/03/2027". */
export function brDate(iso: string): string {
	return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

const MONTH_NAMES = [
	"janeiro",
	"fevereiro",
	"março",
	"abril",
	"maio",
	"junho",
	"julho",
	"agosto",
	"setembro",
	"outubro",
	"novembro",
	"dezembro",
];

/** "2027-03" → "março de 2027". */
export function monthName(month: string): string {
	return `${MONTH_NAMES[Number(month.slice(5, 7)) - 1]} de ${month.slice(0, 4)}`;
}
