import { Badge } from "./ui/badge.tsx";

/**
 * How many follow-ups are overdue, next to the "Retornos" menu item; nothing
 * when none is. The number comes with the clinic shell (`getClinicShell`,
 * read on every navigation and reload), so it is in the server-rendered page
 * and follows what was just saved.
 *
 * Example: `<OverdueFollowUpsBadge count={shell.overdueFollowUps} />`.
 */
export function OverdueFollowUpsBadge({ count }: { count: number }) {
	if (count <= 0) return null;
	return (
		<Badge variant="destructive" className="px-1.5 tabular-nums">
			<span className="sr-only">Retornos atrasados: </span>
			{count}
		</Badge>
	);
}
