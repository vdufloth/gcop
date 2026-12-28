import { useCallback, useEffect, useRef, useState } from "react";
import {
	FormDialog,
	failureOf,
	type SubmitOutcome,
} from "../../../components/form-dialog.tsx";
import { FormField } from "../../../components/form-field.tsx";
import { clampMonth } from "../../../components/month-search.ts";
import { MonthSelect } from "../../../components/month-select.tsx";
import { addMonths, formatMonth, type YearMonth } from "../../../core/domain/dates.ts";
import {
	type OpenSeriesExpense,
	type SeriesEnding,
	seriesEnding,
} from "../../../core/domain/expense-series.ts";
import { counted } from "../../../core/domain/text.ts";
import type { ExpenseView } from "../../../core/use-cases/expenses.ts";
import { failureText, readSignedIn } from "../../../lib/session-gate.ts";
import {
	finishExpenseSeries,
	getOpenExpensesOfSeries,
} from "../../../server/expense-series.functions.ts";

const CANNOT_COUNT =
	"Não foi possível conferir o que será excluído. Tente de novo em instantes.";

const SESSION_ENDED_COUNTING =
	"Sua sessão terminou. Entre de novo para conferir o que será excluído.";

const DOUBLE_TAP_MS = 600;

function pause(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/** What is still to pay of a recurring expense, read when the dialog opens. */
function useOpenExpenses(clinic: string, seriesId: string) {
	const [expenses, setExpenses] = useState<OpenSeriesExpense[] | null>(null);
	/** Why there is no count, when it could not be read. */
	const [failure, setFailure] = useState<string | null>(null);
	/** Only the last reading counts. */
	const readings = useRef(0);

	const read = useCallback(async () => {
		readings.current += 1;
		const reading = readings.current;
		const input = { id: seriesId };
		const data = { clinicSlug: clinic, input };
		try {
			const found = await readSignedIn(() => getOpenExpensesOfSeries({ data }));
			if (readings.current !== reading) return;
			setExpenses(found);
			setFailure(null);
		} catch (error) {
			if (readings.current !== reading) return;
			// Old numbers may be wrong by now: none is better.
			setExpenses(null);
			setFailure(failureText(error, CANNOT_COUNT, SESSION_ENDED_COUNTING));
		}
	}, [clinic, seriesId]);

	useEffect(() => {
		void read();
		return () => {
			readings.current += 1;
		};
	}, [read]);

	return { expenses, failure, read };
}

/**
 * Asks from which month on a recurring expense no longer happens, and says what
 * that deletes. The numbers go along with the request: if they are no longer
 * true, nothing is deleted and the new ones are shown.
 */
export function EndSeriesDialog({
	clinic,
	expense,
	series,
	onClose,
	onSaved,
}: {
	clinic: string;
	expense: ExpenseView;
	series: NonNullable<ExpenseView["series"]>;
	onClose: () => void;
	onSaved: (message: string) => Promise<void>;
}) {
	const first = addMonths(series.startMonth, 1);
	const last = series.endMonth ?? addMonths(first, 120);
	const [fromMonth, setFromMonth] = useState(() =>
		clampMonth(expense.seriesMonth ?? first, { first, last }),
	);
	const { expenses, failure, read } = useOpenExpenses(clinic, series.id);
	const ending = expenses && seriesEnding(expenses, fromMonth);

	async function submit(): Promise<SubmitOutcome> {
		if (!ending) {
			// The same button ends it next: a double tap must not reach that.
			await Promise.all([read(), pause(DOUBLE_TAP_MS)]);
			return "stay";
		}
		const { count, overdue, different } = ending;
		const seen = { count, overdue, different };
		const input = { id: series.id, version: series.version, fromMonth, seen };
		const result = await finishExpenseSeries({ data: { clinicSlug: clinic, input } });
		if (!result.ok) {
			await read();
			return failureOf(result);
		}
		await onSaved(
			`Recorrência encerrada; ${counted(result.value.deleted, "despesa a pagar excluída", "despesas a pagar excluídas")}.`,
		);
		return "done";
	}

	return (
		<FormDialog
			open
			onOpenChange={(next) => {
				if (!next) onClose();
			}}
			title={`Encerrar “${expense.description}”`}
			description={`A partir do mês escolhido esta despesa deixa de se repetir: as ainda não pagas daquele mês em diante são excluídas; as pagas ficam. Começou em ${formatMonth(series.startMonth)}.`}
			// A month chosen is not worth asking about.
			disposable
			destructive={failure === null}
			submitLabel={failure === null ? "Encerrar" : "Conferir de novo"}
			pendingLabel={failure === null ? "Encerrando…" : "Conferindo…"}
			onSubmit={submit}
		>
			<FormField label="Deixa de acontecer a partir de" htmlFor="end-from">
				<MonthSelect
					id="end-from"
					label="Deixa de acontecer a partir de"
					value={fromMonth}
					onChange={(month) => setFromMonth(month as YearMonth)}
					range={{ first, last }}
				/>
			</FormField>
			<div role="status" className="rounded-lg border p-3 text-sm">
				{ending ? <WhatGoes ending={ending} /> : null}
				{ending ? null : (failure ?? "Conferindo o que será excluído…")}
			</div>
		</FormDialog>
	);
}

function WhatGoes({ ending: { count, overdue, different } }: { ending: SeriesEnding }) {
	if (count === 0) return "Nenhuma despesa a pagar será excluída.";
	return (
		<>
			<p className="font-medium">
				{counted(
					count,
					"despesa a pagar será excluída",
					"despesas a pagar serão excluídas",
				)}
				.
			</p>
			{overdue > 0 ? <p>{counted(overdue, "já venceu", "já venceram")}.</p> : null}
			{different > 0 ? (
				<p>
					{counted(
						different,
						"está diferente da recorrência atual",
						"estão diferentes da recorrência atual",
					)}
					.
				</p>
			) : null}
		</>
	);
}
