import type { SettlementStatus } from "../core/domain/entry.ts";
import {
	FOLLOW_UP_STATUS_LABELS,
	type FollowUpStatus,
} from "../core/domain/follow-up.ts";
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

const FOLLOW_UP_VARIANT: Record<FollowUpStatus, "outline" | "secondary" | "default"> = {
	unscheduled: "outline",
	scheduled: "secondary",
	attended: "default",
	dropped: "outline",
};

/** Status of a follow-up: Não agendado, Agendado, Compareceu or Desistiu. */
export function FollowUpStatusBadge({ status }: { status: FollowUpStatus }) {
	return (
		<Badge variant={FOLLOW_UP_VARIANT[status]}>{FOLLOW_UP_STATUS_LABELS[status]}</Badge>
	);
}
