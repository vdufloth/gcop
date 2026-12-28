import {
	FormDialog,
	failureOf,
	type SubmitOutcome,
} from "../../../components/form-dialog.tsx";
import { FormField } from "../../../components/form-field.tsx";
import { FormInput } from "../../../components/form-input.tsx";
import { INVALID_AMOUNT, MoneyInput } from "../../../components/money-input.tsx";
import { formatDate, type IsoDate } from "../../../core/domain/dates.ts";
import type { ExpenseDates } from "../../../core/domain/expense.ts";
import { readMoney } from "../../../core/domain/money.ts";
import type { ExpenseView } from "../../../core/use-cases/expenses.ts";
import { markExpensePaid } from "../../../server/expenses.functions.ts";

/** Marks an expense paid: the day (today by default) and what was actually paid. */
export function PayDialog({
	clinic,
	expense,
	today,
	onClose,
	onSaved,
}: {
	clinic: string;
	expense: ExpenseView;
	today: IsoDate;
	onClose: () => void;
	onSaved: (message: string, dates: ExpenseDates[], joint: string) => Promise<void>;
}) {
	async function submit(form: FormData): Promise<SubmitOutcome> {
		const paidDate = String(form.get("paidDate") ?? "");
		const amountCents = readMoney(String(form.get("amount") ?? ""));
		// The fields say so themselves before this runs (`FormDialog`).
		if (amountCents === null) return { fields: { "pay-amount": INVALID_AMOUNT } };
		const input = { id: expense.id, version: expense.version, paidDate, amountCents };
		const result = await markExpensePaid({ data: { clinicSlug: clinic, input } });
		if (!result.ok)
			return failureOf(result, {
				paidDate: "pay-date",
				amountCents: "pay-amount",
			});
		await onSaved(
			"Pagamento registrado.",
			[{ dueDate: expense.dueDate, paidDate }],
			" em",
		);
		return "done";
	}

	return (
		<FormDialog
			open
			onOpenChange={(next) => {
				if (!next) onClose();
			}}
			title={`Pagar “${expense.description}”`}
			description={`Vencimento em ${formatDate(expense.dueDate)}. No fluxo de caixa ela passa a contar no mês do pagamento.`}
			submitLabel="Registrar pagamento"
			pendingLabel="Registrando…"
			onSubmit={submit}
		>
			<FormField label="Pago em" htmlFor="pay-date">
				<FormInput
					id="pay-date"
					name="paidDate"
					type="date"
					defaultValue={today}
					max={today}
					required
					data-missing="Informe a data do pagamento."
				/>
			</FormField>
			<FormField
				label="Valor pago"
				htmlFor="pay-amount"
				hint="Com juros ou desconto, o valor da despesa passa a ser este."
			>
				<MoneyInput
					id="pay-amount"
					name="amount"
					defaultCents={expense.amountCents}
					required
					data-missing="Informe o valor pago."
				/>
			</FormField>
		</FormDialog>
	);
}
