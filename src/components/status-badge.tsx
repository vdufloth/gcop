import type { SettlementStatus } from "../core/domain/appointment.ts";
import {
	FOLLOW_UP_STATUS_LABELS,
	type FollowUpStatus,
} from "../core/domain/follow-up.ts";
import { Badge } from "./ui/badge.tsx";

/*
 * The status colours are the same in every theme (styles.css, "Colours that
 * do not change with the theme"): a status means the same in every clinic.
 * None uses the theme's tint (`secondary`), which in some theme would look
 * like one of them (src/lib/theme-contrast.test.ts checks both).
 */

/** Marks a deactivated record in a list, in grey; active ones show nothing. */
export function InactiveBadge({ active }: { active: boolean }) {
	return active ? null : (
		<Badge
			variant="ghost"
			className="bg-status-inactive text-status-inactive-foreground"
		>
			Inativo
		</Badge>
	);
}

const SETTLEMENT: Record<SettlementStatus, { label: string; colors: string }> = {
	open: { label: "Em aberto", colors: "bg-status-open text-status-open-foreground" },
	partial: {
		label: "Parcial",
		colors: "bg-status-partial text-status-partial-foreground",
	},
	paid: { label: "Pago", colors: "bg-status-paid text-status-paid-foreground" },
};

/** Settlement status of an appointment: Em aberto, Parcial or Pago. */
export function SettlementBadge({ status }: { status: SettlementStatus }) {
	const { label, colors } = SETTLEMENT[status];
	return (
		<Badge variant="ghost" className={colors}>
			{label}
		</Badge>
	);
}

/** The status names, for filters. */
export const SETTLEMENT_OPTIONS: { value: SettlementStatus; label: string }[] = (
	Object.keys(SETTLEMENT) as SettlementStatus[]
).map((value) => ({ value, label: SETTLEMENT[value].label }));

/**
 * "Não agendado" is what asks for something to be done: the strongest of them.
 * "Agendado" in a calm colour of its own; "Compareceu" in the green of done.
 */
const FOLLOW_UP_LOOK: Record<
	FollowUpStatus,
	{ variant: "outline" | "ghost"; colors?: string }
> = {
	unscheduled: {
		variant: "ghost",
		colors: "bg-status-unscheduled text-status-unscheduled-foreground",
	},
	scheduled: {
		variant: "ghost",
		colors: "bg-status-scheduled text-status-scheduled-foreground",
	},
	attended: { variant: "ghost", colors: "bg-status-paid text-status-paid-foreground" },
	dropped: { variant: "outline", colors: "text-muted-foreground" },
};

/** Status of a follow-up: Não agendado, Agendado, Compareceu or Desistiu. */
export function FollowUpStatusBadge({ status }: { status: FollowUpStatus }) {
	const { variant, colors } = FOLLOW_UP_LOOK[status];
	return (
		<Badge variant={variant} className={colors}>
			{FOLLOW_UP_STATUS_LABELS[status]}
		</Badge>
	);
}
