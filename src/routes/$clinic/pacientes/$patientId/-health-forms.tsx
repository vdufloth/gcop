import { Link, useNavigate } from "@tanstack/react-router";
import { Archive, Plus } from "lucide-react";
import { useRef, useState } from "react";
import { ConfirmDialog } from "../../../../components/confirm-dialog.tsx";
import { EmptyState } from "../../../../components/empty-state.tsx";
import { failureOf, type SubmitOutcome } from "../../../../components/form-dialog.tsx";
import { MoreText } from "../../../../components/more-text.tsx";
import { Badge } from "../../../../components/ui/badge.tsx";
import { Button } from "../../../../components/ui/button.tsx";
import { SAVE_FAILED } from "../../../../components/use-one-tap.ts";
import { useSaved } from "../../../../components/use-saved.ts";
import { formatDate } from "../../../../core/domain/dates.ts";
import { counted } from "../../../../core/domain/text.ts";
import type {
	HealthFormSummary,
	PatientHealth,
} from "../../../../core/use-cases/health-forms.ts";
import { failureText } from "../../../../lib/session-gate.ts";
import { toast } from "../../../../lib/toasts.ts";
import {
	addHealthForm,
	dropHealthForm,
	markHealthFormArchived,
} from "../../../../server/health-forms.functions.ts";
import { archivedText, completionText, respondentText } from "./-health-form-labels.ts";

interface PatientOfForms {
	clinic: string;
	patientId: string;
	/** An inactive patient gets no new form. */
	active: boolean;
}

/** Every health form of the patient, newest first, with what can be done to each. */
export function HealthFormsPanel({
	health,
	...patient
}: PatientOfForms & { health: PatientHealth }) {
	const { forms } = health;
	const draft = forms.find((form) => form.status === "draft");
	return (
		// A section: the focus of a discarded draft goes to its title.
		<section aria-label="Fichas de saúde" className="flex flex-col gap-3">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<h2 className="font-medium">Fichas de saúde</h2>
				{patient.active && !draft && forms.length > 0 ? (
					<StartFormButton {...patient} label="Atualizar ficha" />
				) : null}
			</div>
			{forms.length === 0 ? (
				<EmptyState title="Nenhuma ficha de saúde para este paciente.">
					{patient.active ? (
						<StartFormButton {...patient} label="Preencher ficha" />
					) : null}
				</EmptyState>
			) : (
				<ul className="flex flex-col gap-3">
					{forms.map((form) => (
						<HealthFormItem key={form.id} form={form} {...patient} />
					))}
				</ul>
			)}
			{forms.some((form) => form.status === "completed") ? (
				<p className="text-sm text-muted-foreground">
					Ficha concluída não pode ser alterada. Para corrigir ou atualizar, crie outra:
					ela já vem com as respostas da anterior.
				</p>
			) : null}
		</section>
	);
}

/** Opens the patient's draft, making it when there is none. */
function StartFormButton({
	clinic,
	patientId,
	label,
}: PatientOfForms & { label: string }) {
	const navigate = useNavigate();
	const [pending, setPending] = useState(false);
	/** Set synchronously: two taps must not send two requests. */
	const starting = useRef(false);

	async function start() {
		if (starting.current) return;
		starting.current = true;
		setPending(true);
		try {
			const result = await addHealthForm({
				data: { clinicSlug: clinic, input: { patientId } },
			});
			if (!result.ok) return void toast.error(result.message);
			await navigate({
				to: "/$clinic/pacientes/$patientId/fichas/$formId/preencher",
				params: { clinic, patientId, formId: result.value.id },
			});
		} catch (error) {
			toast.error(failureText(error, SAVE_FAILED));
		} finally {
			starting.current = false;
			setPending(false);
		}
	}

	return (
		<Button size="sm" onClick={start} aria-disabled={pending}>
			<Plus aria-hidden="true" />
			{label}
		</Button>
	);
}

function ContinueLink({ clinic, patientId, formId }: FormAddress) {
	return (
		<Button size="sm" asChild>
			<Link
				to="/$clinic/pacientes/$patientId/fichas/$formId/preencher"
				params={{ clinic, patientId, formId }}
			>
				Continuar
			</Link>
		</Button>
	);
}

interface FormAddress {
	clinic: string;
	patientId: string;
	formId: string;
}

function HealthFormItem({
	form,
	clinic,
	patientId,
}: PatientOfForms & { form: HealthFormSummary }) {
	const address = { clinic, patientId, formId: form.id };
	const title = `Ficha de ${formatDate(form.date)}`;
	const { completion } = form;
	const isDraft = form.status === "draft";
	return (
		<li className="flex flex-col gap-3 rounded-lg border p-4">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div className="min-w-0">
					<div className="flex flex-wrap items-center gap-2">
						<h3 className="font-medium">{title}</h3>
						<FormBadges form={form} />
					</div>
					{completion ? (
						<p className="mt-1 text-sm">
							Concluída {completionText(completion, form.date)}
						</p>
					) : null}
					<p className="mt-1 text-sm wrap-anywhere text-muted-foreground">
						{isDraft ? draftText(form) : completedText(form)}
					</p>
				</div>
				<div className="flex flex-wrap gap-2">
					{isDraft ? (
						<>
							<ContinueLink {...address} />
							<DiscardButton clinic={clinic} form={form} title={title} />
						</>
					) : (
						<>
							<ArchiveButton clinic={clinic} form={form} />
							<Button size="sm" variant="outline" asChild>
								<Link
									to="/$clinic/pacientes/$patientId/fichas/$formId"
									params={address}
								>
									Ver e imprimir
								</Link>
							</Button>
						</>
					)}
				</div>
			</div>
			{!isDraft ? <Changes previous={form.previous} /> : null}
		</li>
	);
}

export function FormBadges({
	form,
}: {
	form: Pick<HealthFormSummary, "status" | "archivedOn">;
}) {
	if (form.status === "draft") {
		return (
			<Badge variant="ghost" className="bg-status-open text-status-open-foreground">
				Rascunho
			</Badge>
		);
	}
	return (
		<>
			<Badge variant="ghost" className="bg-status-paid text-status-paid-foreground">
				Concluída
			</Badge>
			{form.archivedOn === null ? (
				<Badge
					variant="ghost"
					className="bg-status-scheduled text-status-scheduled-foreground"
				>
					Falta arquivar
				</Badge>
			) : null}
		</>
	);
}

function draftText(form: HealthFormSummary): string {
	const progress = `${form.reviewedCount} de ${counted(form.sectionCount, "seção conferida", "seções conferidas")}`;
	if (!form.previous) return progress;
	return `Atualização da ficha de ${formatDate(form.previous.date)} · ${progress}`;
}

function completedText(form: HealthFormSummary): string {
	return `Respondida por ${respondentText(form.respondent)} · ${archivedText(form.archivedOn)}`;
}

/** What is different from the form before it. */
function Changes({ previous }: { previous: HealthFormSummary["previous"] }) {
	if (!previous) return null;
	const since = formatDate(previous.date);
	const { changes, hasPrivateChange } = previous;
	if (changes.length === 0 && !hasPrivateChange) {
		return (
			<p className="text-sm text-muted-foreground">Nada mudou desde a de {since}.</p>
		);
	}
	return (
		<div className="rounded-md bg-muted px-4 py-3 text-sm">
			<h4 className="font-medium">O que mudou desde {since}</h4>
			<ul className="mt-1 flex list-disc flex-col gap-2 pl-5">
				{changes.map(({ questionId, label, from, to }) => (
					<li key={questionId} className="wrap-anywhere">
						{label}
						<dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
							<dt className="text-muted-foreground">Antes</dt>
							<dd>
								<MoreText lines={3} about={`antes, ${label}`}>
									{from}
								</MoreText>
							</dd>
							<dt className="text-muted-foreground">Agora</dt>
							<dd>
								<MoreText lines={3} about={`agora, ${label}`}>
									{to}
								</MoreText>
							</dd>
						</dl>
					</li>
				))}
				{hasPrivateChange ? (
					<li>Outra resposta de Saúde geral mudou: veja na ficha.</li>
				) : null}
			</ul>
		</div>
	);
}

function DiscardButton({
	clinic,
	form,
	title,
}: {
	clinic: string;
	form: HealthFormSummary;
	title: string;
}) {
	const [asking, setAsking] = useState(false);
	const saved = useSaved();

	async function discard(): Promise<SubmitOutcome> {
		const result = await dropHealthForm({
			data: { clinicSlug: clinic, input: { id: form.id } },
		});
		if (!result.ok) return failureOf(result);
		await saved("Rascunho descartado.");
		return "done";
	}

	return (
		<>
			<Button size="sm" variant="outline" onClick={() => setAsking(true)}>
				Descartar
			</Button>
			<ConfirmDialog
				open={asking}
				onOpenChange={setAsking}
				title="Descartar rascunho?"
				destructive
				description={`As respostas da ${title.toLowerCase()} serão perdidas. As fichas concluídas ficam como estão.`}
				confirmLabel="Descartar"
				pendingLabel="Descartando…"
				onConfirm={discard}
			/>
		</>
	);
}

/** "Marcar como arquivada" once the signed paper is filed, and its way back. */
export function ArchiveButton({
	clinic,
	form,
}: {
	clinic: string;
	form: Pick<HealthFormSummary, "id" | "version" | "archivedOn">;
}) {
	const saved = useSaved();
	const [pending, setPending] = useState(false);
	const archived = form.archivedOn !== null;

	async function toggle() {
		if (pending) return;
		setPending(true);
		try {
			const input = { id: form.id, version: form.version, archived: !archived };
			const result = await markHealthFormArchived({
				data: { clinicSlug: clinic, input },
			});
			if (!result.ok) return void toast.error(result.message);
			await saved(
				archived ? "Arquivamento desfeito." : "Ficha marcada como arquivada.",
			);
		} catch (error) {
			toast.error(failureText(error, SAVE_FAILED));
		} finally {
			setPending(false);
		}
	}

	return (
		<Button
			size="sm"
			variant={archived ? "ghost" : "outline"}
			onClick={toggle}
			// Not `disabled`: that would drop the keyboard focus.
			aria-disabled={pending}
		>
			{archived ? null : <Archive aria-hidden="true" />}
			{archived ? "Desfazer arquivamento" : "Marcar como arquivada"}
		</Button>
	);
}

/** The state of the health form on the patient's summary, with the next step. */
export function HealthFormCard({
	health,
	...patient
}: PatientOfForms & { health: PatientHealth }) {
	const [latest] = health.forms;
	const draft = health.forms.find((form) => form.status === "draft");
	const completed = health.forms.find((form) => form.status === "completed");
	const { clinic, patientId } = patient;
	return (
		<section
			aria-label="Ficha de saúde"
			className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4"
		>
			<div className="min-w-0">
				<h2 className="font-medium">Ficha de saúde</h2>
				<p className="mt-1 text-sm text-muted-foreground">
					{draft ? `Ficha de ${formatDate(draft.date)} em andamento. ` : null}
					{completed
						? `Última concluída em ${formatDate(completed.date)}: ${archivedText(completed.archivedOn).toLowerCase()}.`
						: "Nenhuma ficha concluída."}
				</p>
			</div>
			<div className="flex flex-wrap gap-2">
				{draft ? (
					<ContinueLink clinic={clinic} patientId={patientId} formId={draft.id} />
				) : null}
				{patient.active && !draft ? (
					<StartFormButton
						{...patient}
						label={completed ? "Atualizar ficha" : "Preencher ficha"}
					/>
				) : null}
				{latest ? (
					<Button size="sm" variant="outline" asChild>
						<Link
							to="/$clinic/pacientes/$patientId"
							params={{ clinic, patientId }}
							search={{ tab: "ficha" }}
						>
							Ver fichas
						</Link>
					</Button>
				) : null}
			</div>
		</section>
	);
}
