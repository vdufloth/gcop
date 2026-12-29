import { useRouter } from "@tanstack/react-router";
import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { ActiveSwitch } from "../../../components/active-switch.tsx";
import { EmptyState } from "../../../components/empty-state.tsx";
import {
	FormDialog,
	failureOf,
	type SubmitOutcome,
} from "../../../components/form-dialog.tsx";
import { FormField } from "../../../components/form-field.tsx";
import { LimitedInput } from "../../../components/limited-field.tsx";
import { PercentInput, readPercent } from "../../../components/percent-input.tsx";
import { Button } from "../../../components/ui/button.tsx";
import {
	Table,
	TableBody,
	TableCaption,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "../../../components/ui/table.tsx";
import { useToggleActive } from "../../../components/use-toggle-active.ts";
import { formatPercent } from "../../../core/domain/money.ts";
import { TEXT_LIMITS } from "../../../core/domain/text.ts";
import { toast } from "../../../lib/toasts.ts";
import {
	addPartner,
	savePartner,
	togglePartner,
} from "../../../server/settings.functions.ts";

const INVALID_COMMISSION = "Comissão inválida. Use um número como 40 ou 37,5.";

interface PartnerRow {
	id: string;
	name: string;
	commissionRateBps: number;
	active: boolean;
}

export function PartnersList({
	clinic,
	partners,
}: {
	clinic: string;
	partners: PartnerRow[];
}) {
	const router = useRouter();
	const toggle = useToggleActive(clinic, togglePartner, {
		reactivated: "Parceiro reativado.",
		deactivated: "Parceiro desativado.",
	});
	/** `"new"`, the partner being edited, or null when the dialog is closed. */
	const [editing, setEditing] = useState<PartnerRow | "new" | null>(null);
	const current = editing === "new" ? null : editing;

	async function submit(form: FormData): Promise<SubmitOutcome> {
		const commissionRateBps = readPercent(form.get("commissionRate"));
		if (commissionRateBps === null) {
			return { fields: { "partner-commission": INVALID_COMMISSION } };
		}
		const fields = { name: String(form.get("name") ?? ""), commissionRateBps };
		const result = current
			? await savePartner({
					data: { clinicSlug: clinic, input: { id: current.id, ...fields } },
				})
			: await addPartner({ data: { clinicSlug: clinic, input: fields } });
		if (!result.ok)
			return failureOf(result, {
				name: "partner-name",
				commissionRateBps: "partner-commission",
			});
		await router.invalidate();
		toast.success(current ? "Parceiro salvo." : "Parceiro cadastrado.");
		return "done";
	}

	return (
		<div className="flex flex-col gap-3">
			<div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
				<h2 className="font-medium">Parceiros</h2>
				<Button size="sm" onClick={() => setEditing("new")}>
					<Plus aria-hidden="true" />
					Novo parceiro
				</Button>
			</div>
			{partners.length === 0 ? (
				<EmptyState title="Nenhum parceiro cadastrado.">
					Parceiros recebem comissão sobre os atendimentos.
				</EmptyState>
			) : (
				<Table>
					<TableCaption className="sr-only">Parceiros</TableCaption>
					<TableHeader>
						<TableRow>
							<TableHead scope="col">Nome</TableHead>
							<TableHead scope="col" className="text-right">
								Comissão
							</TableHead>
							<TableHead scope="col" className="w-0">
								<span className="sr-only">Situação</span>
							</TableHead>
							<TableHead scope="col" className="w-0">
								<span className="sr-only">Ações</span>
							</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{partners.map((partner) => (
							<TableRow key={partner.id}>
								{/* A long name wraps (anywhere) instead of widening the table. */}
								<TableCell className="whitespace-normal">
									<span className="wrap-anywhere">{partner.name}</span>
								</TableCell>
								<TableCell className="text-right tabular-nums">
									{formatPercent(partner.commissionRateBps)}
								</TableCell>
								<TableCell className="text-right">
									<ActiveSwitch
										name={partner.name}
										active={partner.active}
										onChange={(active) => toggle(partner.id, active)}
									/>
								</TableCell>
								<TableCell>
									<Button
										variant="ghost"
										size="icon"
										onClick={() => setEditing(partner)}
										aria-label={`Editar ${partner.name}`}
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
				title={current ? "Editar parceiro" : "Novo parceiro"}
				description="A comissão vale para os próximos atendimentos; os já criados mantêm o percentual da época."
				onSubmit={submit}
			>
				<FormField label="Nome" htmlFor="partner-name">
					<LimitedInput
						id="partner-name"
						name="name"
						defaultValue={current?.name ?? ""}
						limit={TEXT_LIMITS.name}
						autoComplete="off"
						required
						data-missing="Informe o nome."
					/>
				</FormField>
				<FormField label="Comissão" htmlFor="partner-commission">
					<PercentInput
						id="partner-commission"
						name="commissionRate"
						defaultBps={current?.commissionRateBps}
						required
						invalidText={INVALID_COMMISSION}
					/>
				</FormField>
			</FormDialog>
		</div>
	);
}
