import { useRef } from "react";
import {
	FormDialog,
	failureOf,
	type SubmitOutcome,
} from "../../../components/form-dialog.tsx";
import { FormField } from "../../../components/form-field.tsx";
import { MoneyInput } from "../../../components/money-input.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { formatMonth, type YearMonth } from "../../../core/domain/dates.ts";
import type { FixedCostCell } from "../../../core/domain/fixed-cost.ts";
import { readMoney } from "../../../core/domain/money.ts";
import type { FixedCostRow } from "../../../core/use-cases/fixed-costs.ts";
import { saveFixedCostMonth } from "../../../server/fixed-costs.functions.ts";
import { standardHint } from "./-cost-labels.ts";

/**
 * The amount of one item in one month: type another amount, or empty the
 * field to go back to the item's standard amount.
 */
export function MonthAmountDialog({
	clinic,
	item,
	month,
	cell,
	onClose,
	onSaved,
}: {
	clinic: string;
	item: FixedCostRow;
	month: YearMonth;
	cell: FixedCostCell;
	onClose: () => void;
	onSaved: (message: string) => Promise<void>;
}) {
	const field = useRef<HTMLInputElement>(null);
	const typed = cell.source === "override";

	async function submit(form: FormData): Promise<SubmitOutcome> {
		const text = String(form.get("amount") ?? "").trim();
		const amountCents = text === "" ? null : readMoney(text);
		if (text !== "" && amountCents === null) return { error: "Valor inválido." };
		// Nothing typed over nothing typed: there is nothing to save.
		if (amountCents === null && !typed) return "done";
		const result = await saveFixedCostMonth({
			data: { clinicSlug: clinic, input: { id: item.id, month, amountCents } },
		});
		if (!result.ok) return failureOf(result);
		await onSaved(
			amountCents === null ? "Mês de volta ao valor padrão." : "Valor do mês salvo.",
		);
		return "done";
	}

	/** Empties the field and saves: the month goes back to the standard amount. */
	function backToStandard() {
		const input = field.current;
		if (!input) return;
		input.value = "";
		input.form?.requestSubmit();
	}

	return (
		<FormDialog
			open
			onOpenChange={(next) => {
				if (!next) onClose();
			}}
			title={item.description}
			description={`Valor de ${formatMonth(month)}`}
			onSubmit={submit}
		>
			<FormField
				label="Valor do mês"
				htmlFor="month-amount"
				hint={standardHint(item, month)}
			>
				<MoneyInput
					ref={field}
					id="month-amount"
					name="amount"
					defaultCents={typed ? cell.amountCents : null}
					autoFocus
				/>
			</FormField>
			{typed ? (
				<Button
					type="button"
					variant="outline"
					className="self-start"
					onClick={backToStandard}
				>
					Voltar ao valor padrão
				</Button>
			) : null}
		</FormDialog>
	);
}
