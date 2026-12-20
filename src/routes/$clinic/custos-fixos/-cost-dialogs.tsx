import { useRouter } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog, NoticeDialog } from "../../../components/confirm-dialog.tsx";
import { failureOf, type SubmitOutcome } from "../../../components/form-dialog.tsx";
import type { YearMonth } from "../../../core/domain/dates.ts";
import { newId } from "../../../core/domain/id.ts";
import type { FixedCostRow } from "../../../core/use-cases/fixed-costs.ts";
import { removeFixedCost } from "../../../server/fixed-costs.functions.ts";
import { EndCostDialog } from "./-end-dialog.tsx";
import { CostItemDialog } from "./-item-dialog.tsx";
import { MonthAmountDialog } from "./-month-dialog.tsx";

type Open =
	/** `id` is chosen when the dialog opens, so a repeated save creates one item. */
	| { kind: "new"; id: string }
	| { kind: "edit"; item: FixedCostRow }
	| { kind: "month"; item: FixedCostRow; month: YearMonth }
	| { kind: "end"; item: FixedCostRow }
	| { kind: "delete"; item: FixedCostRow }
	| null;

export interface FixedCostDialogs {
	add: () => void;
	edit: (item: FixedCostRow) => void;
	/** Opens the amount of one month of an item. */
	editMonth: (item: FixedCostRow, month: YearMonth) => void;
	/** Render this once in the screen. */
	dialogs: ReactNode;
}

interface Shared {
	clinic: string;
	months: YearMonth[];
	currentMonth: YearMonth;
	categories: string[];
}

/**
 * State and wiring of the fixed-cost dialogs (new item, edit, month amount,
 * end, delete): which one is open, the toast and reloading the screen after a
 * change.
 *
 * Example: `const costs = useFixedCostDialogs({ clinic, months, currentMonth,
 * categories });` then `costs.editMonth(item, "2027-03")` and `{costs.dialogs}`.
 */
export function useFixedCostDialogs(shared: Shared): FixedCostDialogs {
	const router = useRouter();
	const [open, setOpen] = useState<Open>(null);
	const close = () => setOpen(null);

	async function saved(message: string) {
		toast.success(message);
		await router.invalidate();
	}

	return {
		add: () => setOpen({ kind: "new", id: newId() }),
		edit: (item) => setOpen({ kind: "edit", item }),
		editMonth: (item, month) => setOpen({ kind: "month", item, month }),
		dialogs: (
			<OpenDialog
				open={open}
				shared={shared}
				onClose={close}
				onSaved={saved}
				onEnd={(item) => setOpen({ kind: "end", item })}
				onDelete={(item) => setOpen({ kind: "delete", item })}
			/>
		),
	};
}

function OpenDialog({
	open,
	shared,
	onClose,
	onSaved,
	onEnd,
	onDelete,
}: {
	open: Open;
	shared: Shared;
	onClose: () => void;
	onSaved: (message: string) => Promise<void>;
	onEnd: (item: FixedCostRow) => void;
	onDelete: (item: FixedCostRow) => void;
}) {
	if (open === null) return null;
	const { clinic, months, currentMonth, categories } = shared;
	if (open.kind === "month") {
		const cell = open.item.cells[months.indexOf(open.month)];
		if (!cell) return null;
		return (
			<MonthAmountDialog
				clinic={clinic}
				item={open.item}
				month={open.month}
				cell={cell}
				onClose={onClose}
				onSaved={onSaved}
			/>
		);
	}
	if (open.kind === "end") {
		return (
			<EndCostDialog
				clinic={clinic}
				item={open.item}
				currentMonth={currentMonth}
				onClose={onClose}
				onSaved={onSaved}
			/>
		);
	}
	if (open.kind === "delete") {
		return (
			<DeleteCost
				clinic={clinic}
				item={open.item}
				onClose={onClose}
				onSaved={onSaved}
			/>
		);
	}
	return (
		<CostItemDialog
			// A new id (or another item) starts the form over.
			key={open.kind === "new" ? open.id : open.item.id}
			clinic={clinic}
			target={open.kind === "new" ? { newId: open.id } : { item: open.item }}
			currentMonth={currentMonth}
			categories={categories}
			onClose={onClose}
			onSaved={onSaved}
			onEnd={onEnd}
			onDelete={onDelete}
		/>
	);
}

/** Confirms the deletion, or says why the item can only be ended. */
function DeleteCost({
	clinic,
	item,
	onClose,
	onSaved,
}: {
	clinic: string;
	item: FixedCostRow;
	onClose: () => void;
	onSaved: (message: string) => Promise<void>;
}) {
	const closeWhenShut = (next: boolean) => {
		if (!next) onClose();
	};

	async function remove(): Promise<SubmitOutcome> {
		const result = await removeFixedCost({
			data: { clinicSlug: clinic, input: { id: item.id } },
		});
		if (!result.ok) return failureOf(result);
		await onSaved("Custo fixo excluído.");
		return "done";
	}

	if (!item.deletable) {
		return (
			<NoticeDialog
				open
				onOpenChange={closeWhenShut}
				title="Este custo não pode ser excluído"
				description={`“${item.description}” já conta em meses anteriores ao atual; excluir mudaria o resumo desses meses. Use “Encerrar” para ele deixar de contar daqui para frente.`}
			/>
		);
	}
	return (
		<ConfirmDialog
			open
			onOpenChange={closeWhenShut}
			title={`Excluir “${item.description}”?`}
			description="O item e os valores digitados para ele serão apagados. Nenhum mês anterior ao atual muda."
			confirmLabel="Excluir"
			pendingLabel="Excluindo…"
			onConfirm={remove}
		/>
	);
}
