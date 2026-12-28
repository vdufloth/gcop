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
import { MoneyInput } from "../../../components/money-input.tsx";
import { InactiveBadge } from "../../../components/status-badge.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { Switch } from "../../../components/ui/switch.tsx";
import {
	Table,
	TableBody,
	TableCaption,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "../../../components/ui/table.tsx";
import { useOneTap } from "../../../components/use-one-tap.ts";
import { type Cents, formatBRL, readMoney } from "../../../core/domain/money.ts";
import { TEXT_LIMITS } from "../../../core/domain/text.ts";
import { toast } from "../../../lib/toasts.ts";
import type { ActionResult, ClinicRequest } from "../../../server/action.ts";

interface Item {
	id: string;
	name: string;
	active: boolean;
	/** The usual price, in the lists that have one (`withPrice`). */
	defaultAmountCents?: Cents | null;
}

/** What the dialog sends of an item. */
interface Fields {
	name: string;
	defaultAmountCents?: Cents | null;
}

type Action<Input> = (options: {
	data: ClinicRequest<Input>;
}) => Promise<ActionResult<unknown>>;

/**
 * A settings list whose items have little more than a name: payment methods and,
 * `withPrice`, procedures.
 */
export function NameList({
	clinic,
	items,
	labels,
	actions,
	withPrice = false,
}: {
	clinic: string;
	items: Item[];
	labels: {
		title: string;
		add: string;
		edit: string;
		/** The verb of the row's button ("Editar"). */
		editVerb: string;
		empty: string;
		/** The toasts of the switch ("Procedimento reativado."). */
		reactivated: string;
		deactivated: string;
	};
	actions: {
		add: Action<Fields>;
		save: Action<Fields & { id: string }>;
		toggle: Action<{ id: string; active: boolean }>;
	};
	/** The items have an optional usual price. */
	withPrice?: boolean;
}) {
	const router = useRouter();
	const save = useOneTap();
	/** `"new"`, the item being edited, or null when the dialog is closed. */
	const [editing, setEditing] = useState<Item | "new" | null>(null);
	const current = editing === "new" ? null : editing;

	async function submit(form: FormData): Promise<SubmitOutcome> {
		const fields: Fields = { name: String(form.get("name") ?? "") };
		// An amount that is not one was already refused by its own field.
		if (withPrice) fields.defaultAmountCents = readMoney(form.get("price"));
		const result = current
			? await actions.save({
					data: { clinicSlug: clinic, input: { id: current.id, ...fields } },
				})
			: await actions.add({ data: { clinicSlug: clinic, input: fields } });
		if (!result.ok) {
			return failureOf(result, { name: "item-name", defaultAmountCents: "item-price" });
		}
		await router.invalidate();
		toast.success("Salvo.");
		return "done";
	}

	function toggle(item: Item, active: boolean) {
		const input = { id: item.id, active };
		return save(
			() => actions.toggle({ data: { clinicSlug: clinic, input } }),
			active ? labels.reactivated : labels.deactivated,
		);
	}

	return (
		<div className="flex flex-col gap-3">
			<div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
				<h2 className="font-medium">{labels.title}</h2>
				<Button size="sm" onClick={() => setEditing("new")}>
					<Plus aria-hidden="true" />
					{labels.add}
				</Button>
			</div>
			{items.length === 0 ? (
				<EmptyState title={labels.empty} />
			) : (
				<Table>
					<TableCaption className="sr-only">{labels.title}</TableCaption>
					<TableHeader>
						<TableRow>
							<TableHead scope="col">Nome</TableHead>
							{withPrice ? (
								<TableHead scope="col" className="hidden text-right sm:table-cell">
									Preço padrão
								</TableHead>
							) : null}
							<TableHead scope="col" className="w-0 text-right">
								Ativo
							</TableHead>
							<TableHead scope="col" className="w-0">
								<span className="sr-only">Ações</span>
							</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{items.map((item) => (
							<TableRow key={item.id}>
								{/* A long name wraps (anywhere) instead of widening the table. */}
								<TableCell className="whitespace-normal">
									<span className="mr-2 wrap-anywhere">{item.name}</span>
									<InactiveBadge active={item.active} />
									{withPrice && item.defaultAmountCents ? (
										<span className="block text-sm text-muted-foreground tabular-nums sm:hidden">
											{formatBRL(item.defaultAmountCents)}
										</span>
									) : null}
								</TableCell>
								{withPrice ? (
									<TableCell className="hidden text-right tabular-nums sm:table-cell">
										{item.defaultAmountCents ? formatBRL(item.defaultAmountCents) : "—"}
									</TableCell>
								) : null}
								<TableCell className="text-right">
									<Switch
										checked={item.active}
										onCheckedChange={(active) => toggle(item, active)}
										aria-label={`${item.name}: ativo`}
									/>
								</TableCell>
								<TableCell>
									<Button
										variant="ghost"
										size="icon"
										onClick={() => setEditing(item)}
										aria-label={`${labels.editVerb} ${item.name}`}
									>
										<Pencil aria-hidden="true" />
									</Button>
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			)}
			<FormDialog
				open={editing !== null}
				onOpenChange={(open) => {
					if (!open) setEditing(null);
				}}
				title={current ? labels.edit : labels.add}
				onSubmit={submit}
			>
				<FormField label="Nome" htmlFor="item-name">
					<LimitedInput
						id="item-name"
						name="name"
						defaultValue={current?.name ?? ""}
						limit={TEXT_LIMITS.name}
						autoComplete="off"
						required
						data-missing="Informe o nome."
					/>
				</FormField>
				{withPrice ? (
					<FormField
						label="Preço padrão (opcional)"
						htmlFor="item-price"
						hint="Ao escolher o procedimento num atendimento, preenche o valor se ele estiver vazio. Não muda os atendimentos já criados."
					>
						<MoneyInput
							id="item-price"
							name="price"
							defaultCents={current?.defaultAmountCents}
						/>
					</FormField>
				) : null}
			</FormDialog>
		</div>
	);
}
