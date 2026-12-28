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
import { LimitedInput, LimitedTextarea } from "../../../components/limited-field.tsx";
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
import { TEXT_LIMITS } from "../../../core/domain/text.ts";
import { toast } from "../../../lib/toasts.ts";
import { addPayer, savePayer, togglePayer } from "../../../server/payers.functions.ts";

interface PayerRow {
	id: string;
	name: string;
	notes: string | null;
	active: boolean;
}

/** Who pays the clinic without being a patient (a city hall, a company). */
export function PayersList({ clinic, payers }: { clinic: string; payers: PayerRow[] }) {
	const router = useRouter();
	const save = useOneTap();
	/** `"new"`, the payer being edited, or null when the dialog is closed. */
	const [editing, setEditing] = useState<PayerRow | "new" | null>(null);
	const current = editing === "new" ? null : editing;

	async function submit(form: FormData): Promise<SubmitOutcome> {
		const fields = {
			name: String(form.get("name") ?? ""),
			notes: String(form.get("notes") ?? ""),
		};
		const result = current
			? await savePayer({
					data: { clinicSlug: clinic, input: { id: current.id, ...fields } },
				})
			: await addPayer({ data: { clinicSlug: clinic, input: fields } });
		if (!result.ok)
			return failureOf(result, { name: "payer-name", notes: "payer-notes" });
		await router.invalidate();
		toast.success(current ? "Pagador salvo." : "Pagador cadastrado.");
		return "done";
	}

	function toggle(payer: PayerRow, active: boolean) {
		const input = { id: payer.id, active };
		return save(
			() => togglePayer({ data: { clinicSlug: clinic, input } }),
			active ? "Pagador reativado." : "Pagador desativado.",
		);
	}

	return (
		<div className="flex flex-col gap-3">
			<div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
				<div>
					<h2 className="font-medium">Pagadores</h2>
					<p className="text-sm text-muted-foreground">
						Quem paga a clínica sem ser paciente, como uma prefeitura. O que eles pagam
						entra em Recebimentos, como “Outra receita”.
					</p>
				</div>
				<Button size="sm" onClick={() => setEditing("new")}>
					<Plus aria-hidden="true" />
					Novo pagador
				</Button>
			</div>
			{payers.length === 0 ? (
				<EmptyState title="Nenhum pagador cadastrado." />
			) : (
				<PayersTable payers={payers} onEdit={setEditing} onToggle={toggle} />
			)}
			<FormDialog
				open={editing !== null}
				onOpenChange={(open) => {
					if (!open) setEditing(null);
				}}
				title={current ? "Editar pagador" : "Novo pagador"}
				onSubmit={submit}
			>
				<FormField label="Nome" htmlFor="payer-name">
					<LimitedInput
						id="payer-name"
						name="name"
						defaultValue={current?.name ?? ""}
						limit={TEXT_LIMITS.name}
						autoComplete="off"
						required
						data-missing="Informe o nome."
					/>
				</FormField>
				<FormField label="Observações" htmlFor="payer-notes">
					<LimitedTextarea
						id="payer-notes"
						name="notes"
						defaultValue={current?.notes ?? ""}
						limit={TEXT_LIMITS.text}
						rows={3}
					/>
				</FormField>
			</FormDialog>
		</div>
	);
}

function PayersTable({
	payers,
	onEdit,
	onToggle,
}: {
	payers: PayerRow[];
	onEdit: (payer: PayerRow) => void;
	onToggle: (payer: PayerRow, active: boolean) => void;
}) {
	return (
		<Table>
			<TableCaption className="sr-only">Pagadores</TableCaption>
			<TableHeader>
				<TableRow>
					<TableHead scope="col">Nome</TableHead>
					<TableHead scope="col" className="w-0 text-right">
						Ativo
					</TableHead>
					<TableHead scope="col" className="w-0">
						<span className="sr-only">Ações</span>
					</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{payers.map((payer) => (
					<TableRow key={payer.id}>
						{/* Long text wraps (anywhere) instead of widening the table. */}
						<TableCell className="whitespace-normal">
							<span className="mr-2 wrap-anywhere">{payer.name}</span>
							<InactiveBadge active={payer.active} />
							{payer.notes ? (
								<span className="block text-sm wrap-anywhere text-muted-foreground">
									{payer.notes}
								</span>
							) : null}
						</TableCell>
						<TableCell className="text-right">
							<Switch
								checked={payer.active}
								onCheckedChange={(active) => onToggle(payer, active)}
								aria-label={`${payer.name}: ativo`}
							/>
						</TableCell>
						<TableCell>
							<Button
								variant="ghost"
								size="icon"
								onClick={() => onEdit(payer)}
								aria-label={`Editar ${payer.name}`}
							>
								<Pencil aria-hidden="true" />
							</Button>
						</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
	);
}
