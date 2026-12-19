import {
	FormDialog,
	failureOf,
	type SubmitOutcome,
} from "../../../components/form-dialog.tsx";
import { FormField } from "../../../components/form-field.tsx";
import { MoneyInput } from "../../../components/money-input.tsx";
import { MONTH_RANGE } from "../../../components/month-search.ts";
import { Button } from "../../../components/ui/button.tsx";
import { Input } from "../../../components/ui/input.tsx";
import type { YearMonth } from "../../../core/domain/dates.ts";
import { readMoney } from "../../../core/domain/money.ts";
import type {
	CreateFixedCostInput,
	FixedCostRow,
} from "../../../core/use-cases/fixed-costs.ts";
import { addFixedCost, saveFixedCost } from "../../../server/fixed-costs.functions.ts";

/** A new item (with the id it will be created with) or the one being edited. */
export type CostTarget = { newId: string } | { item: FixedCostRow };

type Fields = Omit<CreateFixedCostInput, "id">;

/**
 * The item fields as typed, or the message of what is wrong with them. An
 * empty standard amount means "no standard amount".
 *
 * Example: `readCostFields(form)` → `{ fields: { description: "Aluguel", ... } }`.
 */
export function readCostFields(form: FormData): { fields: Fields } | { error: string } {
	const text = (name: string) => String(form.get(name) ?? "").trim();
	const amount = text("defaultAmount");
	const defaultCents = amount === "" ? null : readMoney(amount);
	if (amount !== "" && defaultCents === null) {
		return { error: "Valor padrão inválido." };
	}
	return {
		fields: {
			description: text("description"),
			category: text("category"),
			defaultCents,
			activeFrom: text("activeFrom"),
			activeUntil: text("activeUntil"),
		},
	};
}

/** Creates or edits a fixed cost; editing also leads to "Encerrar" and "Excluir". */
export function CostItemDialog({
	clinic,
	target,
	currentMonth,
	categories,
	onClose,
	onSaved,
	onEnd,
	onDelete,
}: {
	clinic: string;
	target: CostTarget;
	currentMonth: YearMonth;
	categories: string[];
	onClose: () => void;
	onSaved: (message: string) => Promise<void>;
	onEnd: (item: FixedCostRow) => void;
	onDelete: (item: FixedCostRow) => void;
}) {
	const item = "item" in target ? target.item : null;

	async function submit(form: FormData): Promise<SubmitOutcome> {
		const read = readCostFields(form);
		if ("error" in read) return read;
		const result =
			"item" in target
				? await saveFixedCost({
						data: {
							clinicSlug: clinic,
							input: {
								id: target.item.id,
								version: target.item.version,
								...read.fields,
							},
						},
					})
				: await addFixedCost({
						data: { clinicSlug: clinic, input: { id: target.newId, ...read.fields } },
					});
		if (!result.ok) return failureOf(result);
		await onSaved(item ? "Custo fixo salvo." : "Custo fixo cadastrado.");
		return "done";
	}

	return (
		<FormDialog
			open
			onOpenChange={(next) => {
				if (!next) onClose();
			}}
			title={item ? "Editar custo fixo" : "Novo custo fixo"}
			onSubmit={submit}
		>
			<CostFields item={item} currentMonth={currentMonth} categories={categories} />
			{item ? (
				<div className="flex flex-wrap gap-2 border-t pt-4">
					<Button type="button" variant="outline" size="sm" onClick={() => onEnd(item)}>
						Encerrar…
					</Button>
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={() => onDelete(item)}
					>
						Excluir…
					</Button>
				</div>
			) : null}
		</FormDialog>
	);
}

function CostFields({
	item,
	currentMonth,
	categories,
}: {
	item: FixedCostRow | null;
	currentMonth: YearMonth;
	categories: string[];
}) {
	const month = { type: "month", min: MONTH_RANGE.first, max: MONTH_RANGE.last };
	return (
		<>
			<FormField label="Descrição" htmlFor="cost-description">
				<Input
					id="cost-description"
					name="description"
					defaultValue={item?.description ?? ""}
					maxLength={120}
					autoComplete="off"
					required
				/>
			</FormField>
			<FormField
				label="Categoria"
				htmlFor="cost-category"
				hint="Opcional. Escreva uma nova ou escolha uma já usada."
			>
				<Input
					id="cost-category"
					name="category"
					list="cost-categories"
					defaultValue={item?.category ?? ""}
					maxLength={60}
					autoComplete="off"
				/>
				<datalist id="cost-categories">
					{categories.map((category) => (
						<option key={category} value={category} />
					))}
				</datalist>
			</FormField>
			<FormField
				label="Valor padrão por mês"
				htmlFor="cost-default"
				hint="Deixe vazio se o valor muda todo mês: aí só conta o que for digitado em cada mês."
			>
				<MoneyInput
					id="cost-default"
					name="defaultAmount"
					defaultCents={item?.defaultCents ?? null}
				/>
			</FormField>
			<div className="grid grid-cols-2 gap-3">
				<FormField label="Conta a partir de" htmlFor="cost-from">
					<Input
						id="cost-from"
						name="activeFrom"
						defaultValue={item ? (item.activeFrom ?? "") : currentMonth}
						{...month}
					/>
				</FormField>
				<FormField label="Último mês" htmlFor="cost-until">
					<Input
						id="cost-until"
						name="activeUntil"
						defaultValue={item?.activeUntil ?? ""}
						{...month}
					/>
				</FormField>
			</div>
			<p className="text-xs text-muted-foreground">
				O valor padrão conta do primeiro ao último mês. Sem primeiro mês, conta também
				nos meses passados; sem último, continua contando.
			</p>
		</>
	);
}
