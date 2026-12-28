import { counted } from "../core/domain/text.ts";
import { Badge } from "./ui/badge.tsx";

/**
 * How many invoices are to be issued, next to the "Notas fiscais" menu item;
 * nothing when none is. Grey, unlike `OverdueFollowUpsBadge`: it is work to do,
 * and it does not add to the badge of "Mais". The number comes with the clinic
 * shell and is the one of "Notas a emitir" on the screen.
 *
 * Example: `<PendingInvoicesCount count={shell.pendingInvoices} />`.
 */
export function PendingInvoicesCount({ count }: { count: number }) {
	if (count <= 0) return null;
	return (
		<Badge
			variant="outline"
			className="bg-muted px-1.5 text-muted-foreground tabular-nums"
		>
			<span aria-hidden="true">{count}</span>
			<span className="sr-only">{counted(count, "nota", "notas")} a emitir</span>
		</Badge>
	);
}
