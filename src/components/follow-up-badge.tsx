import { useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { getOverdueFollowUpCount } from "../server/follow-ups.functions.ts";
import { Badge } from "./ui/badge.tsx";

/**
 * The menu shows the badge in more than one place at once (top row, "Mais",
 * the sheet): they share one read per screen load instead of one each.
 */
let shared: { key: string; count: Promise<number> } | null = null;

function overdueCount(clinic: string, loadedAt: number): Promise<number> {
	const key = `${clinic}:${loadedAt}`;
	if (shared?.key !== key) {
		const count = getOverdueFollowUpCount({ data: { clinicSlug: clinic } });
		shared = { key, count };
	}
	return shared.count;
}

/**
 * How many follow-ups are overdue, read again whenever a screen loads or
 * reloads (`router.invalidate()` after a save), so it follows what was just
 * marked. Zero while unknown.
 *
 * Example: `const overdue = useOverdueFollowUps("exemplo")` → `3`.
 */
export function useOverdueFollowUps(clinic: string): number {
	// Moves on whenever any screen on display got fresh data from its loader.
	const loadedAt = useRouterState({
		select: (state) =>
			state.matches.reduce((latest, match) => Math.max(latest, match.updatedAt), 0),
	});
	const [count, setCount] = useState(0);

	useEffect(() => {
		let current = true;
		overdueCount(clinic, loadedAt).then(
			(found) => {
				if (current) setCount(found);
			},
			// The badge is a hint: a failed read leaves the last number.
			() => undefined,
		);
		return () => {
			current = false;
		};
	}, [clinic, loadedAt]);

	return count;
}

/**
 * The overdue count next to the "Retornos" menu item; nothing for any other
 * destination, or when nothing is overdue.
 *
 * Example: `<OverdueFollowUpsBadge clinic={clinic} to={item.to} />`.
 */
export function OverdueFollowUpsBadge({ clinic, to }: { clinic: string; to: string }) {
	const overdue = useOverdueFollowUps(clinic);
	if (to !== "/$clinic/retornos" || overdue === 0) return null;
	return (
		<Badge variant="destructive" className="px-1.5 tabular-nums">
			<span className="sr-only">Retornos atrasados: </span>
			{overdue}
		</Badge>
	);
}
