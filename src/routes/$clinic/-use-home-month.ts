import { useEffect, useRef, useState } from "react";
import { clampMonth } from "../../components/month-search.ts";
import {
	addMonths,
	FIRST_MONTH,
	monthsBetween,
	type YearMonth,
} from "../../core/domain/dates.ts";
import type { HomeMonth, HomeOverview } from "../../core/use-cases/home.ts";
import { isPlainClick } from "../../lib/plain-click.ts";
import { holdBusy } from "../../lib/screen-busy.ts";
import {
	failureText,
	readSignedIn,
	SESSION_ENDED_SEARCHING,
} from "../../lib/session-gate.ts";
import { toast } from "../../lib/toasts.ts";
import { getHomeMonthFigures } from "../../server/home.functions.ts";

const MONTH_FAILED = "Não foi possível abrir o mês. Tente de novo.";

/** The month of the home's two figures, and how to move to another. */
export interface MonthView {
	/** The month asked for: its name is on screen at once. */
	month: YearMonth;
	/** The figures on screen: of the month before it while `isWaiting`. */
	figures: HomeMonth;
	isWaiting: boolean;
	/** How many months before the current one. */
	monthsBack: number;
	/** The last step, for the figures to come in from that side; 0 before any. */
	direction: -1 | 0 | 1;
	canStep: (count: -1 | 1) => boolean;
	step: (count: -1 | 1) => void;
}

/** The months read since `home` was loaded; another `home` (a change saved) starts over. */
interface MonthsRead {
	home: HomeOverview;
	months: ReadonlyMap<YearMonth, HomeMonth>;
}

const NONE: MonthsRead["months"] = new Map();

/**
 * Runs `onPress` when a link to this same screen is pressed ("Início" in the
 * menu). To the router it is the same as loading again after a change saved,
 * which must keep the month being compared: only the link tells them apart.
 */
function useLinkToHere(onPress: () => void): void {
	const latest = useRef(onPress);
	latest.current = onPress;
	useEffect(() => {
		function heard(event: MouseEvent) {
			const link = event.target instanceof Element ? event.target.closest("a") : null;
			if (!link || !isPlainClick(event)) return;
			// With a hash it only moves within the page ("Pular para o conteúdo").
			const isHere = link.pathname === window.location.pathname && link.hash === "";
			if (isHere) latest.current();
		}
		document.addEventListener("click", heard);
		return () => document.removeEventListener("click", heard);
	}, []);
}

/**
 * The month shown by the home's net profit and appointments: the clinic's
 * current one when the screen opens, then back and forth up to it. It lives in
 * the screen alone (not in the address, nor on the device), so opening the
 * home again shows the current month, "Início" pressed on the home too. A month already seen comes back at once.
 *
 * Example: `const view = useHomeMonth(clinic, home)`, then `view.step(-1)`.
 */
export function useHomeMonth(clinic: string, home: HomeOverview): MonthView {
	const current = home.month;
	/** Null while it is the current month, which may turn while the screen is open. */
	const [picked, setPicked] = useState<YearMonth | null>(null);
	const [direction, setDirection] = useState<MonthView["direction"]>(0);
	const [read, setRead] = useState<MonthsRead>({ home, months: NONE });
	const months = read.home === home ? read.months : NONE;
	const month = picked ?? current.month;
	const found = month === current.month ? current : months.get(month);
	/** The last figures that were of the month asked for. */
	const settled = useRef(current);
	if (found) settled.current = found;
	const isWaiting = found === undefined;

	useLinkToHere(() => setPicked(null));

	useEffect(() => {
		if (!isWaiting) return;
		let isCurrent = true;
		const release = holdBusy();
		readSignedIn(() =>
			getHomeMonthFigures({ data: { clinicSlug: clinic, input: { month } } }),
		)
			.then((answer) => {
				if (!isCurrent) return;
				setRead((before) => ({
					home,
					months: new Map(before.home === home ? before.months : NONE).set(
						month,
						answer,
					),
				}));
			})
			.catch((error: unknown) => {
				if (!isCurrent) return;
				toast.error(failureText(error, MONTH_FAILED, SESSION_ENDED_SEARCHING));
				// Back to the figures on screen, or to the current month when those are
				// the ones that could not be read again.
				const last = settled.current.month;
				setPicked(last === month || last === current.month ? null : last);
			})
			.finally(release);
		return () => {
			isCurrent = false;
			release();
		};
	}, [clinic, home, month, isWaiting, current.month]);

	const stepped = (count: -1 | 1) =>
		clampMonth(addMonths(month, count), { first: FIRST_MONTH, last: current.month });

	return {
		month,
		figures: found ?? settled.current,
		isWaiting,
		monthsBack: monthsBetween(month, current.month),
		direction,
		canStep: (count) => stepped(count) !== month,
		step: (count) => {
			const next = stepped(count);
			if (next === month) return;
			setDirection(count);
			setPicked(next === current.month ? null : next);
		},
	};
}
