import type { SettlementStatus } from "../core/domain/entry.ts";
import { Badge } from "./ui/badge.tsx";

/** Marks a deactivated record in a list; active ones show nothing. */
export function InactiveBadge({ active }: { active: boolean }) {
	return active ? null : <Badge variant="secondary">Inativo</Badge>;
}

const SETTLEMENT: Record<
	SettlementStatus,
	{ label: string; variant: "outline" | "secondary" | "default" }
> = {
	open: { label: "Em aberto", variant: "outline" },
	partial: { label: "Parcial", variant: "secondary" },
	paid: { label: "Pago", variant: "default" },
};

/** Settlement status of an entry: Em aberto, Parcial or Pago. */
export function SettlementBadge({ status }: { status: SettlementStatus }) {
	const { label, variant } = SETTLEMENT[status];
	return <Badge variant={variant}>{label}</Badge>;
}

/** The status names, for filters. */
export const SETTLEMENT_OPTIONS: { value: SettlementStatus; label: string }[] = (
	Object.keys(SETTLEMENT) as SettlementStatus[]
).map((value) => ({ value, label: SETTLEMENT[value].label }));
