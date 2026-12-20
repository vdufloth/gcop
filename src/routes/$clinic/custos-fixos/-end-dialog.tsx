import { NoticeDialog } from "../../../components/confirm-dialog.tsx";
import {
	FormDialog,
	failureOf,
	type SubmitOutcome,
} from "../../../components/form-dialog.tsx";
import { FormField } from "../../../components/form-field.tsx";
import { MONTH_RANGE } from "../../../components/month-search.ts";
import { Input } from "../../../components/ui/input.tsx";
import { formatMonth, type YearMonth } from "../../../core/domain/dates.ts";
import type { FixedCostRow } from "../../../core/use-cases/fixed-costs.ts";
import { finishFixedCost } from "../../../server/fixed-costs.functions.ts";
import { endChoices } from "./-cost-labels.ts";
import { PastMonthsWarning, usePastConfirmation } from "./-past-confirmation.tsx";

const CONFIRM_LABEL = "Encerrar e mudar meses passados";

function endedNote(item: FixedCostRow): string {
	if (item.activeUntil === null) return "";
	return ` Este custo já está encerrado: conta até ${formatMonth(item.activeUntil)}. Aqui só é possível encerrar antes disso.`;
}

/**
 * Asks from which month on the item no longer counts. An item that is already
 * ended only offers months up to its last one: ending never extends it. A
 * month before the current one asks for a second, explicit save.
 */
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
	const past = usePastConfirmation();
	const choices = endChoices(item, currentMonth, MONTH_RANGE);
	const closeWhenShut = (next: boolean) => {
		if (!next) onClose();
	};

	async function submit(form: FormData): Promise<SubmitOutcome> {
		const fromMonth = String(form.get("fromMonth") ?? "");
		if (fromMonth === "") return { error: "Escolha o mês." };
		const input = {
			id: item.id,
			version: item.version,
			fromMonth,
			confirmPastMonths: past.confirmed,
		};
		const result = await finishFixedCost({ data: { clinicSlug: clinic, input } });
		if (!result.ok) return failureOf(result);
		if (past.needs(result.value)) return "stay";
		await onSaved("Custo fixo encerrado.");
		return "done";
	}

	if (choices === null) {
		return (
			<NoticeDialog
				open
				onOpenChange={closeWhenShut}
				title="Este custo já está encerrado"
				description={`“${item.description}” conta só em ${formatMonth(item.activeUntil ?? currentMonth)}: não há mês anterior para encerrar. Para ele não contar em mês nenhum, exclua-o.`}
			/>
		);
	}
	return (
		<FormDialog
			open
			onOpenChange={closeWhenShut}
			title={`Encerrar “${item.description}”`}
			description={`A partir do mês escolhido este custo deixa de contar. Os meses anteriores não mudam; valores digitados para o mês escolhido ou depois são apagados.${endedNote(item)}`}
			submitLabel={past.asked ? CONFIRM_LABEL : "Encerrar"}
			pendingLabel="Encerrando…"
			onSubmit={submit}
		>
			<FormField
				label="Deixa de contar a partir de"
				htmlFor="end-from"
				hint={
					item.activeUntil === null
						? undefined
						: `Até ${formatMonth(choices.max)}, o último mês em que ele conta hoje.`
				}
			>
				<Input
					id="end-from"
					name="fromMonth"
					type="month"
					className="w-auto self-start"
					defaultValue={choices.start}
					min={choices.min}
					max={choices.max}
					aria-required="true"
					onChange={past.reset}
				/>
			</FormField>
			<PastMonthsWarning asked={past.asked} confirmLabel={CONFIRM_LABEL} />
		</FormDialog>
	);
}
