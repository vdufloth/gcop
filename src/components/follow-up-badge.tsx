import { Badge } from "./ui/badge.tsx";

/**
 * How many follow-ups are overdue, next to the "Retornos" menu item; nothing
 * when none is. The number comes with the clinic shell (`getClinicShell`,
 * read on every navigation and reload), so it is in the server-rendered page
 * and follows what was just saved.
 *
 * With `short`, more than 99 shows as "99+", for where three digits do not
 * fit; a screen reader still gets the exact number.
 *
 * Example: `<OverdueFollowUpsBadge count={shell.overdueFollowUps} />`.
 */
export function OverdueFollowUpsBadge({
	count,
	short = false,
}: {
	count: number;
	short?: boolean;
}) {
	if (count <= 0) return null;
	return (
		<Badge
			variant="destructive"
			className="px-1.5 tabular-nums has-[[data-short]]:px-1 has-[[data-short]]:tracking-tighter"
		>
			<span className="sr-only">Retornos atrasados: </span>
			{short && count > 99 ? (
				<>
					<span className="sr-only">{count}</span>
					<span aria-hidden="true" data-short="">
						99+
					</span>
				</>
			) : (
				count
			)}
		</Badge>
	);
}
