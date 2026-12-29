import { Badge } from "../../../../components/ui/badge.tsx";
import type {
	TransferSettlement,
	TransferStatus,
} from "../../../../core/domain/transfer-payment.ts";
import { statusLabel } from "./-payment-text.ts";

const OPEN = "bg-status-open text-status-open-foreground";
const LOOK: Record<TransferStatus, string> = {
	none: "",
	due: OPEN,
	overdue: "bg-status-overdue text-status-overdue-foreground",
	paid: "bg-status-paid text-status-paid-foreground",
	underpaid: OPEN,
	overpaid: OPEN,
};

/** A pagar, Vencido há N dias, Pago, Pago a menos or Pago a mais; nothing when nothing is owed. */
export function TransferStatusBadge({
	settlement,
}: {
	settlement: TransferSettlement;
}) {
	const label = statusLabel(settlement);
	if (label === null) return null;
	return (
		<Badge variant="ghost" className={LOOK[settlement.status]}>
			{label}
		</Badge>
	);
}
