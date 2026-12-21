import {
	FormDialog,
	failureOf,
	type SubmitOutcome,
} from "../../../components/form-dialog.tsx";
import { FormField } from "../../../components/form-field.tsx";
import { MoneyInput } from "../../../components/money-input.tsx";
import { Input } from "../../../components/ui/input.tsx";
import { formatDate, type IsoDate, isIsoDate } from "../../../core/domain/dates.ts";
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
	onSaved: (message: string) => Promise<void>;
}) {
	async function submit(form: FormData): Promise<SubmitOutcome> {
		const paidDate = String(form.get("paidDate") ?? "");
		const amountCents = readMoney(String(form.get("amount") ?? ""));
		if (!isIsoDate(paidDate)) return { error: "Informe a data do pagamento." };
		if (amountCents === null) return { error: "Informe o valor pago." };
		const input = { id: expense.id, version: expense.version, paidDate, amountCents };
		const result = await markExpensePaid({ data: { clinicSlug: clinic, input } });
		if (!result.ok) return failureOf(result);
		await onSaved("Pagamento registrado.");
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
				<Input
					id="pay-date"
					name="paidDate"
					type="date"
					defaultValue={today}
					max={today}
					required
				/>
			</FormField>
			<FormField
				label="Valor pago"
				htmlFor="pay-amount"
				hint="Com juros ou desconto, o valor da despesa passa a ser este."
			>
				<MoneyInput id="pay-amount" name="amount" defaultCents={expense.amountCents} />
			</FormField>
		</FormDialog>
	);
}
