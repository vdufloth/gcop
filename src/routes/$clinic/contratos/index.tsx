import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "../../../components/empty-state.tsx";
import { FormDialog, type SubmitOutcome } from "../../../components/form-dialog.tsx";
import { FormField } from "../../../components/form-field.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { InactiveBadge } from "../../../components/status-badge.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { Input } from "../../../components/ui/input.tsx";
import { Switch } from "../../../components/ui/switch.tsx";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "../../../components/ui/table.tsx";
import { Textarea } from "../../../components/ui/textarea.tsx";
import {
	addPayer,
	getPayers,
	savePayer,
	togglePayer,
} from "../../../server/payers.functions.ts";

export const Route = createFileRoute("/$clinic/contratos/")({
	loader: ({ params }) => getPayers({ data: { clinicSlug: params.clinic } }),
	component: Payers,
});

type PayerRow = Awaited<ReturnType<typeof getPayers>>[number];

function Payers() {
	const payers = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const router = useRouter();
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
		if (!result.ok) return { error: result.message };
		toast.success(current ? "Pagador salvo." : "Pagador cadastrado.");
		await router.invalidate();
		return "done";
	}

	async function toggle(payer: PayerRow, active: boolean) {
		const result = await togglePayer({
			data: { clinicSlug: clinic, input: { id: payer.id, active } },
		});
		if (result.ok) await router.invalidate();
		else toast.error(result.message);
	}

	return (
		<section>
			<PageHeader
				title="Contratos e outras receitas"
				description="Pagadores: quem contrata a clínica sem ser paciente (ex.: uma prefeitura)."
			>
				<Button size="sm" onClick={() => setEditing("new")}>
					<Plus aria-hidden="true" />
					Novo pagador
				</Button>
			</PageHeader>
			{payers.length === 0 ? (
				<EmptyState title="Nenhum pagador cadastrado." />
			) : (
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Pagador</TableHead>
							<TableHead className="w-0 text-right">Ativo</TableHead>
							<TableHead className="w-0" />
						</TableRow>
					</TableHeader>
					<TableBody>
						{payers.map((payer) => (
							<TableRow key={payer.id}>
								<TableCell className="whitespace-normal">
									<span className="mr-2">{payer.name}</span>
									<InactiveBadge active={payer.active} />
									{payer.notes ? (
										<p className="mt-1 text-sm text-muted-foreground">{payer.notes}</p>
									) : null}
								</TableCell>
								<TableCell className="text-right">
									<Switch
										checked={payer.active}
										onCheckedChange={(active) => toggle(payer, active)}
										aria-label={`${payer.name}: ativo`}
									/>
								</TableCell>
								<TableCell>
									<Button
										variant="ghost"
										size="icon"
										onClick={() => setEditing(payer)}
										aria-label={`Editar ${payer.name}`}
									>
										<Pencil aria-hidden="true" />
									</Button>
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			)}
			<p className="mt-6 text-sm text-muted-foreground">
				Os lançamentos de cada pagador aparecerão aqui em breve.
			</p>
			<FormDialog
				open={editing !== null}
				onOpenChange={(open) => {
					if (!open) setEditing(null);
				}}
				title={current ? "Editar pagador" : "Novo pagador"}
				onSubmit={submit}
			>
				<FormField label="Nome" htmlFor="payer-name">
					<Input
						id="payer-name"
						name="name"
						defaultValue={current?.name ?? ""}
						maxLength={120}
						autoComplete="off"
						required
					/>
				</FormField>
				<FormField label="Observações" htmlFor="payer-notes">
					<Textarea
						id="payer-notes"
						name="notes"
						defaultValue={current?.notes ?? ""}
						maxLength={2000}
						rows={3}
					/>
				</FormField>
			</FormDialog>
		</section>
	);
}
