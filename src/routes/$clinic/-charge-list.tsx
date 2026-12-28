import { Link } from "@tanstack/react-router";
import { HandCoins } from "lucide-react";
import type { ReceiptDialogs } from "../../components/receipt-dialogs.tsx";
import { receiptTargetOf } from "../../components/receipt-target.tsx";
import { Button } from "../../components/ui/button.tsx";
import {
	HOME_LINE,
	HOME_ROWS,
	homeHintLooks,
} from "../../components/upcoming-list.tsx";
import type { IsoDate } from "../../core/domain/dates.ts";
import { chargeWhen, type NamedRow } from "../../core/domain/home.ts";
import { formatBRL } from "../../core/domain/money.ts";
import type { OpenCharge } from "../../core/use-cases/home.ts";

/**
 * The first charges still open, each with the button that records the money:
 * "Receber" opens the receipt of an appointment, "Recebi" marks other revenue
 * as received. On a phone the button is an icon, so that name, amount and
 * button fit one line. Patients of the same name say who they are.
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
	const hintLooks = homeHintLooks(charges.map(whoOn));
	return (
		<ul className={HOME_ROWS}>
			{charges.map((charge, index) => (
				<li
					key={charge.of === "appointment" ? charge.appointment.id : charge.revenue.id}
					className="flex min-h-14 flex-wrap items-center justify-end gap-x-2 px-4 py-1.5 md:py-1 xl:px-6"
				>
					<div className="flex min-w-0 flex-1 basis-30 flex-col">
						<ChargeWho clinic={clinic} charge={charge} />
						{hintOf(charge) && hintLooks[index] !== undefined ? (
							<span
								className={`text-sm text-muted-foreground ${HOME_LINE} ${hintLooks[index]}`}
							>
								{hintOf(charge)}
							</span>
						) : null}
						<span
							className={`text-sm leading-tight ${charge.overdue ? "font-medium text-urgency-overdue" : "text-muted-foreground"}`}
						>
							{chargeWhen(charge, today)}
						</span>
					</div>
					<span className="flex shrink-0 items-center gap-2 md:gap-3">
						<span className="font-bold tabular-nums">
							{formatBRL(charge.amountCents)}
						</span>
						<ReceiveButton
							charge={charge}
							hint={hintLooks[index] === undefined ? null : hintOf(charge)}
							actions={actions}
						/>
					</span>
				</li>
			))}
		</ul>
	);
}

/** The name on the row: the patient's or, for other revenue, the payer's. */
function nameOn(charge: OpenCharge): string {
	return charge.of === "appointment"
		? charge.appointment.patientName
		: charge.revenue.payerName;
}

/** Whose the row is; a payer is nobody's homonym but still somebody else. */
function whoOn(charge: OpenCharge): NamedRow {
	const id =
		charge.of === "appointment" ? charge.appointment.patientId : charge.revenue.payerId;
	return { id, name: nameOn(charge) };
}

/** What tells the patient from a homonym; a payer has nothing of the kind. */
function hintOf(charge: OpenCharge): string | null {
	return charge.of === "appointment" ? charge.patientHint : null;
}

/** The patient, leading to the appointment; or the payer, whose record has no page. */
function ChargeWho({ clinic, charge }: { clinic: string; charge: OpenCharge }) {
	if (charge.of === "other") {
		return <span className={`font-bold ${HOME_LINE}`}>{nameOn(charge)}</span>;
	}
	return (
		<Link
			to="/$clinic/atendimentos/$appointmentId"
			params={{ clinic, appointmentId: charge.appointment.id }}
			preload={false}
			className={`${HOME_LINE} font-bold underline-offset-4 outline-offset-[-2px] hover:underline`}
		>
			{nameOn(charge)}
		</Link>
	);
}

function ReceiveButton({
	charge,
	hint,
	actions,
}: {
	charge: OpenCharge;
	/** Tells the patient from a homonym also in the list. */
	hint: string | null;
	actions: Pick<ReceiptDialogs, "add" | "revenues">;
}) {
	const amount = formatBRL(charge.amountCents);
	const who = hint ? `${nameOn(charge)} (${hint})` : nameOn(charge);
	const [label, receive] =
		charge.of === "appointment"
			? (["Receber", () => actions.add(receiptTargetOf(charge.appointment))] as const)
			: (["Recebi", () => actions.revenues.receive(charge.revenue)] as const);
	return (
		<Button
			variant="secondary"
			className="h-11 w-22 font-bold max-sm:w-11 max-sm:px-0"
			onClick={receive}
			aria-label={`${label} ${amount} de ${who}`}
		>
			<HandCoins aria-hidden="true" className="sm:hidden" />
			<span className="max-sm:hidden">{label}</span>
		</Button>
	);
}
