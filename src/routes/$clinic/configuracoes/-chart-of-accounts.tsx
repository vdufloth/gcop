import { useRouter } from "@tanstack/react-router";
import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { EmptyState } from "../../../components/empty-state.tsx";
import {
	FormDialog,
	failureOf,
	type SubmitOutcome,
} from "../../../components/form-dialog.tsx";
import { FormField } from "../../../components/form-field.tsx";
import { LimitedInput } from "../../../components/limited-field.tsx";
import { OptionSelect } from "../../../components/option-select.tsx";
import { InactiveBadge } from "../../../components/status-badge.tsx";
import { Badge } from "../../../components/ui/badge.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { Switch } from "../../../components/ui/switch.tsx";
import { useOneTap } from "../../../components/use-one-tap.ts";
import type { ExpenseGroupKind } from "../../../core/domain/chart-of-accounts.ts";
import { TEXT_LIMITS } from "../../../core/domain/text.ts";
import type { ExpenseCategory } from "../../../core/ports/chart-of-accounts.ts";
import type { ChartGroup } from "../../../core/use-cases/expense-categories.ts";
import { toast } from "../../../lib/toasts.ts";
import {
	addExpenseCategory,
	addExpenseGroup,
	saveExpenseCategory,
	saveExpenseGroup,
	toggleExpenseCategory,
	toggleExpenseGroup,
} from "../../../server/expense-categories.functions.ts";

export const KIND_LABELS: Record<ExpenseGroupKind, string> = {
	result: "Entra no resultado",
	cash_only: "Só no caixa",
};

const KIND_HINT =
	"“Entra no resultado”: as despesas saem do lucro líquido do Resumo mensal. “Só no caixa”: aparecem no fluxo de caixa, mas não no lucro (a guia de imposto, que o Resumo mensal já calcula; compra de equipamento; retirada de lucro).";

type Editing =
	| { kind: "group"; group: ChartGroup | null }
	| { kind: "category"; category: ExpenseCategory | null; groupId: string }
	| null;

/**
 * The chart of accounts: each group (with whether it counts in the result)
 * and its categories, each one renamed, moved or deactivated here. Nothing is
 * deleted: an inactive item only leaves the pickers.
 */
export function ChartOfAccountsList({
	clinic,
	chart,
}: {
	clinic: string;
	chart: ChartGroup[];
}) {
	const router = useRouter();
	const save = useOneTap();
	const [editing, setEditing] = useState<Editing>(null);

	async function done(message: string) {
		await router.invalidate();
		toast.success(message);
	}

	function toggleGroup(group: ChartGroup, active: boolean) {
		const input = { id: group.id, active };
		return save(
			() => toggleExpenseGroup({ data: { clinicSlug: clinic, input } }),
			active ? "Grupo reativado." : "Grupo desativado.",
		);
	}

	function toggleCategory(category: ExpenseCategory, active: boolean) {
		const input = { id: category.id, active };
		return save(
			() => toggleExpenseCategory({ data: { clinicSlug: clinic, input } }),
			active ? "Categoria reativada." : "Categoria desativada.",
		);
	}

	return (
		<div className="flex flex-col gap-4">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<h2 className="font-medium">Plano de contas</h2>
				<Button size="sm" onClick={() => setEditing({ kind: "group", group: null })}>
					<Plus aria-hidden="true" />
					Novo grupo
				</Button>
			</div>
			<p className="text-sm text-muted-foreground">
				Toda despesa tem uma categoria, e cada categoria pertence a um grupo. O fluxo de
				caixa soma por grupo e abre nas categorias.
			</p>
			{chart.length === 0 ? (
				<EmptyState title="Nenhum grupo cadastrado." />
			) : (
				chart.map((group) => (
					<section
						key={group.id}
						aria-labelledby={`group-${group.id}`}
						className="rounded-lg border"
					>
						<header className="flex flex-wrap items-center gap-2 border-b px-4 py-2">
							<h3 id={`group-${group.id}`} className="font-medium wrap-anywhere">
								{group.name}
							</h3>
							<Badge variant="secondary">{KIND_LABELS[group.kind]}</Badge>
							<InactiveBadge active={group.active} />
							<span className="ml-auto flex items-center gap-1">
								<Switch
									checked={group.active}
									onCheckedChange={(active) => toggleGroup(group, active)}
									aria-label={`${group.name}: ativo`}
								/>
								<Button
									variant="ghost"
									size="icon"
									onClick={() => setEditing({ kind: "group", group })}
									aria-label={`Editar o grupo ${group.name}`}
								>
									<Pencil aria-hidden="true" />
								</Button>
							</span>
						</header>
						<ul className="divide-y">
							{group.categories.map((category) => (
								<li key={category.id} className="flex items-center gap-2 px-4 py-1.5">
									<span className="min-w-0 wrap-anywhere">{category.name}</span>
									<InactiveBadge active={category.active} />
									<span className="ml-auto flex items-center gap-1">
										<Switch
											checked={category.active}
											onCheckedChange={(active) => toggleCategory(category, active)}
											aria-label={`${category.name}: ativa`}
										/>
										<Button
											variant="ghost"
											size="icon"
											onClick={() =>
												setEditing({ kind: "category", category, groupId: group.id })
											}
											aria-label={`Editar a categoria ${category.name}`}
										>
											<Pencil aria-hidden="true" />
										</Button>
									</span>
								</li>
							))}
						</ul>
						{group.active ? (
							<div className="border-t px-2 py-1">
								<Button
									variant="ghost"
									size="sm"
									// A long group name takes two lines instead of widening the page.
									className="h-auto max-w-full shrink justify-start py-1.5 text-left whitespace-normal"
									onClick={() =>
										setEditing({ kind: "category", category: null, groupId: group.id })
									}
								>
									<Plus aria-hidden="true" />
									Nova categoria em {group.name}
								</Button>
							</div>
						) : null}
					</section>
				))
			)}
			{editing?.kind === "group" ? (
				<GroupDialog
					clinic={clinic}
					group={editing.group}
					onClose={() => setEditing(null)}
					onSaved={done}
				/>
			) : null}
			{editing?.kind === "category" ? (
				<CategoryDialog
					clinic={clinic}
					chart={chart}
					category={editing.category}
					groupId={editing.groupId}
					onClose={() => setEditing(null)}
					onSaved={done}
				/>
			) : null}
		</div>
	);
}

function GroupDialog({
	clinic,
	group,
	onClose,
	onSaved,
}: {
	clinic: string;
	group: ChartGroup | null;
	onClose: () => void;
	onSaved: (message: string) => Promise<void>;
}) {
	async function submit(form: FormData): Promise<SubmitOutcome> {
		const fields = {
			name: String(form.get("name") ?? ""),
			kind: String(form.get("kind") ?? "") as ExpenseGroupKind,
		};
		const result = group
			? await saveExpenseGroup({
					data: { clinicSlug: clinic, input: { id: group.id, ...fields } },
				})
			: await addExpenseGroup({ data: { clinicSlug: clinic, input: fields } });
		if (!result.ok) return failureOf(result, { name: "group-name" });
		await onSaved(group ? "Grupo salvo." : "Grupo cadastrado.");
		return "done";
	}

	return (
		<FormDialog
			open
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
			title={group ? "Editar grupo" : "Novo grupo"}
			description={
				group
					? "Mudar se o grupo entra no resultado muda o lucro líquido do Resumo mensal em todos os meses em que ele tem despesas, inclusive os passados."
					: undefined
			}
			onSubmit={submit}
		>
			<FormField label="Nome" htmlFor="group-name">
				<LimitedInput
					id="group-name"
					name="name"
					defaultValue={group?.name ?? ""}
					limit={TEXT_LIMITS.name}
					autoComplete="off"
					required
					data-missing="Informe o nome."
				/>
			</FormField>
			<FormField label="No Resumo mensal" htmlFor="group-kind" hint={KIND_HINT}>
				<OptionSelect
					id="group-kind"
					name="kind"
					defaultValue={group?.kind ?? "result"}
					options={(["result", "cash_only"] as const).map((kind) => ({
						value: kind,
						label: KIND_LABELS[kind],
					}))}
				/>
			</FormField>
		</FormDialog>
	);
}

function CategoryDialog({
	clinic,
	chart,
	category,
	groupId,
	onClose,
	onSaved,
}: {
	clinic: string;
	chart: ChartGroup[];
	category: ExpenseCategory | null;
	groupId: string;
	onClose: () => void;
	onSaved: (message: string) => Promise<void>;
}) {
	async function submit(form: FormData): Promise<SubmitOutcome> {
		const fields = {
			name: String(form.get("name") ?? ""),
			groupId: String(form.get("groupId") ?? ""),
		};
		const result = category
			? await saveExpenseCategory({
					data: { clinicSlug: clinic, input: { id: category.id, ...fields } },
				})
			: await addExpenseCategory({ data: { clinicSlug: clinic, input: fields } });
		if (!result.ok)
			return failureOf(result, {
				name: "category-name",
				groupId: "category-group",
			});
		await onSaved(category ? "Categoria salva." : "Categoria cadastrada.");
		return "done";
	}

	const groups = chart.filter((group) => group.active || group.id === groupId);
	return (
		<FormDialog
			open
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
			title={category ? "Editar categoria" : "Nova categoria"}
			description={
				category
					? "As despesas da categoria vão junto se ela mudar de grupo."
					: undefined
			}
			onSubmit={submit}
		>
			<FormField label="Nome" htmlFor="category-name">
				<LimitedInput
					id="category-name"
					name="name"
					defaultValue={category?.name ?? ""}
					limit={TEXT_LIMITS.name}
					autoComplete="off"
					required
					data-missing="Informe o nome."
				/>
			</FormField>
			<FormField label="Grupo" htmlFor="category-group">
				<OptionSelect
					id="category-group"
					name="groupId"
					defaultValue={groupId}
					options={groups.map((group) => ({ value: group.id, label: group.name }))}
				/>
			</FormField>
		</FormDialog>
	);
}
