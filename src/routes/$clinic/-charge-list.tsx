import { Link } from "@tanstack/react-router";
import type { ReceiptDialogs } from "../../components/receipt-dialogs.tsx";
import { receiptTargetOf } from "../../components/receipt-target.tsx";
import { Button } from "../../components/ui/button.tsx";
import { HOME_ROWS } from "../../components/upcoming-list.tsx";
import type { IsoDate } from "../../core/domain/dates.ts";
import { chargeWhen } from "../../core/domain/home.ts";
import { formatBRL } from "../../core/domain/money.ts";
import type { OpenCharge } from "../../core/use-cases/home.ts";

/**
 * The first charges still open, each with the button that records the money:
 * "Receber" opens the receipt of an appointment, "Recebi" marks other revenue
 * as received. With a long amount or on a narrow phone, amount and button go
 * to a second line.
 *
 * Example: `<ChargeList clinic={clinic} charges={charges.items} today={today}
 * actions={receipts} />`, with `useReceiptDialogs`.
 */
export function ChargeList({
	clinic,
	charges,
	today,
	actions,
}: {
	clinic: string;
	charges: OpenCharge[];
	today: IsoDate;
	actions: Pick<ReceiptDialogs, "add" | "revenues">;
}) {
	return (
		<ul className={HOME_ROWS}>
			{charges.map((charge) => (
				<li
					key={charge.of === "appointment" ? charge.appointment.id : charge.revenue.id}
					className="flex min-h-14 flex-wrap items-center justify-end gap-x-2 px-4 py-1.5 xl:px-6"
				>
					<div className="flex min-w-0 flex-1 basis-30 flex-col">
						<ChargeWho clinic={clinic} charge={charge} />
						<span
							className={`text-sm ${charge.overdue ? "font-medium text-urgency-overdue" : "text-muted-foreground"}`}
						>
							{chargeWhen(charge, today)}
						</span>
					</div>
					<span className="flex shrink-0 items-center gap-2 md:gap-3">
						<span className="font-bold tabular-nums">
							{formatBRL(charge.amountCents)}
						</span>
						<ReceiveButton charge={charge} actions={actions} />
					</span>
				</li>
			))}
		</ul>
	);
}

/** The patient, leading to the appointment; or the payer, whose record has no page. */
function ChargeWho({ clinic, charge }: { clinic: string; charge: OpenCharge }) {
	if (charge.of === "other") {
		return <span className="truncate font-bold">{charge.revenue.payerName}</span>;
	}
	return (
		<Link
			to="/$clinic/atendimentos/$appointmentId"
			params={{ clinic, appointmentId: charge.appointment.id }}
			preload={false}
			className="truncate font-bold underline-offset-4 outline-offset-[-2px] hover:underline"
		>
			{charge.appointment.patientName}
		</Link>
	);
}

function ReceiveButton({
	charge,
	actions,
}: {
	charge: OpenCharge;
	actions: Pick<ReceiptDialogs, "add" | "revenues">;
}) {
	const amount = formatBRL(charge.amountCents);
	const [label, who, receive] =
		charge.of === "appointment"
			? ([
					"Receber",
					charge.appointment.patientName,
					() => actions.add(receiptTargetOf(charge.appointment)),
				] as const)
			: ([
					"Recebi",
					charge.revenue.payerName,
					() => actions.revenues.receive(charge.revenue),
				] as const);
	return (
		<Button
			variant="secondary"
			className="h-11 w-22 font-bold"
			onClick={receive}
			aria-label={`${label} ${amount} de ${who}`}
		>
			{label}
		</Button>
	);
}
