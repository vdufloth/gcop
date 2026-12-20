import {
	FormDialog,
	failureOf,
	type SubmitOutcome,
} from "../../../components/form-dialog.tsx";
import { FormField } from "../../../components/form-field.tsx";
import { MONTH_RANGE } from "../../../components/month-search.ts";
import { Input } from "../../../components/ui/input.tsx";
import { addMonths, type YearMonth } from "../../../core/domain/dates.ts";
import type { FixedCostRow } from "../../../core/use-cases/fixed-costs.ts";
import { finishFixedCost } from "../../../server/fixed-costs.functions.ts";

/**
 * The first month an item may stop counting in: the one after its first
 * active month.
 *
 * Example: `earliestEnd({ activeFrom: "2027-03" })` → `"2027-04"`.
 */
export function earliestEnd(item: Pick<FixedCostRow, "activeFrom">): YearMonth {
	return item.activeFrom === null
		? addMonths(MONTH_RANGE.first, 1)
		: addMonths(item.activeFrom, 1);
}

/** Asks from which month on the item no longer counts. */
export function EndCostDialog({
	clinic,
	item,
	currentMonth,
	onClose,
	onSaved,
}: {
	clinic: string;
	item: FixedCostRow;
	currentMonth: YearMonth;
	onClose: () => void;
	onSaved: (message: string) => Promise<void>;
}) {
	const earliest = earliestEnd(item);

	async function submit(form: FormData): Promise<SubmitOutcome> {
		const fromMonth = String(form.get("fromMonth") ?? "");
		if (fromMonth === "") return { error: "Escolha o mês." };
		const result = await finishFixedCost({
			data: {
				clinicSlug: clinic,
				input: { id: item.id, version: item.version, fromMonth },
			},
		});
		if (!result.ok) return failureOf(result);
		await onSaved("Custo fixo encerrado.");
		return "done";
	}

	return (
		<FormDialog
			open
			onOpenChange={(next) => {
				if (!next) onClose();
			}}
			title={`Encerrar “${item.description}”`}
			description="A partir do mês escolhido este custo deixa de contar. Os meses anteriores não mudam; valores digitados para o mês escolhido ou depois são apagados."
			submitLabel="Encerrar"
			pendingLabel="Encerrando…"
			onSubmit={submit}
		>
			<FormField label="Deixa de contar a partir de" htmlFor="end-from">
				<Input
					id="end-from"
					name="fromMonth"
					type="month"
					className="w-auto self-start"
					defaultValue={currentMonth > earliest ? currentMonth : earliest}
					min={earliest}
					max={MONTH_RANGE.last}
					required
				/>
			</FormField>
		</FormDialog>
	);
}
