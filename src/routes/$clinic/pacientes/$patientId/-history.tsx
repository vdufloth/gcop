import { getRouteApi, Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { type ReactNode, useState } from "react";
import { ChoiceChips } from "../../../../components/choice-chips.tsx";
import {
	type NoteDialogs,
	useNoteDialogs,
} from "../../../../components/clinical-note-dialogs.tsx";
import { ClinicalNoteText } from "../../../../components/clinical-note-text.tsx";
import { EmptyState } from "../../../../components/empty-state.tsx";
import { Badge } from "../../../../components/ui/badge.tsx";
import { Button } from "../../../../components/ui/button.tsx";
import { useClinicOptions } from "../../../../components/use-clinic.ts";
import { formatDate, type IsoDate } from "../../../../core/domain/dates.ts";
import { FOLLOW_UP_STATUS_LABELS } from "../../../../core/domain/follow-up.ts";
import {
	CONDITIONS,
	dailyMarks,
	isPresence,
	MARK_KIND_LABELS,
	markText,
	type ToothCondition,
	type ToothMark,
} from "../../../../core/domain/odontogram/marks.ts";
import {
	type HistoryItem,
	type HistoryKind,
	patientHistory,
} from "../../../../core/domain/patient-history.ts";
import { counted } from "../../../../core/domain/text.ts";
import type { AppointmentView } from "../../../../core/use-cases/appointments.ts";
import type { ClinicalNoteView } from "../../../../core/use-cases/clinical-notes.ts";
import type { FollowUpView } from "../../../../core/use-cases/follow-ups.ts";
import type { HealthFormSummary } from "../../../../core/use-cases/health-forms.ts";
import { respondentText } from "./-health-form-labels.ts";

const route = getRouteApi("/$clinic/pacientes/$patientId/");

const FILTERS: { value: HistoryKind | null; label: string }[] = [
	{ value: null, label: "Tudo" },
	{ value: "note", label: "Anotações" },
	{ value: "form", label: "Fichas" },
	{ value: "teeth", label: "Dentes" },
	{ value: "appointment", label: "Atendimentos" },
	{ value: "followUp", label: "Retornos" },
];

type PatientData = ReturnType<typeof route.useLoaderData>;

type Item = HistoryItem<
	ClinicalNoteView,
	HealthFormSummary,
	{ date: IsoDate; marks: ToothMark[] },
	AppointmentView,
	FollowUpView
>;

function historyOf(data: PatientData, today: IsoDate): Item[] {
	const { notes, health, appointments, followUps } = data;
	const teeth = dailyMarks(data.teeth);
	return patientHistory({
		notes,
		forms: health.forms,
		teeth,
		appointments,
		followUps,
		today,
	});
}

/** What happened with the patient, newest first, and "Nova anotação". */
export function PatientHistory() {
	const data = route.useLoaderData();
	const { clinic } = route.useParams();
	const { today } = useClinicOptions();
	const [kind, setKind] = useState<HistoryKind | null>(null);
	const dialogs = useNoteDialogs(clinic);
	const { patient } = data;

	function addNote() {
		// Under another filter the new note would be saved and not be seen.
		if (kind !== "note") setKind(null);
		dialogs.addVisit(patient.id);
	}

	const items = historyOf(data, today).filter(
		(item) => kind === null || item.kinds.includes(kind),
	);
	return (
		// A section: the focus of a deleted row goes to its title.
		<section aria-label="Histórico" className="flex flex-col gap-4">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<h2 className="font-medium">Histórico</h2>
				{patient.active ? (
					<Button size="sm" onClick={() => addNote()}>
						<Plus aria-hidden="true" />
						Nova anotação
					</Button>
				) : null}
			</div>
			<ChoiceChips
				legend="Mostrar no histórico"
				hideLegend
				choices={FILTERS}
				isOn={(value) => value === kind}
				onPick={setKind}
			/>
			{items.length === 0 ? (
				<EmptyState
					title={
						kind === null ? "Nada no histórico deste paciente." : "Nada deste tipo."
					}
				/>
			) : (
				<ol aria-label="Histórico" className="divide-y border-y">
					{items.map((item) => (
						<HistoryRow key={keyOf(item)} item={item} clinic={clinic} notes={dialogs} />
					))}
				</ol>
			)}
			{dialogs.dialogs}
		</section>
	);
}

function keyOf(item: Item): string {
	if (item.of === "note") return item.note.id;
	if (item.of === "form") return item.form.id;
	if (item.of === "teeth") return item.teeth.date;
	if (item.of === "appointment") return item.appointment.id;
	return item.followUp.id;
}

function HistoryRow({
	item,
	clinic,
	notes,
}: {
	item: Item;
	clinic: string;
	notes: NoteDialogs;
}) {
	const { patientId } = route.useParams();
	const { today } = useClinicOptions();
	const date = item.date ? formatDate(item.date) : "Sem data";
	if (item.of === "note") {
		const { note } = item;
		return (
			<Row
				date={date}
				badge={<Kind colors="bg-secondary text-secondary-foreground">Anotação</Kind>}
				title={
					note.appointment ? (
						<AppointmentLink clinic={clinic} appointmentId={note.appointment.id}>
							{note.appointment.procedureName ?? "Atendimento"}
						</AppointmentLink>
					) : (
						"Sem atendimento registrado"
					)
				}
			>
				<ClinicalNoteText note={note} actions={notes} />
			</Row>
		);
	}
	if (item.of === "form") {
		const { form } = item;
		return (
			<Row
				date={date}
				badge={<Kind colors="bg-status-paid text-status-paid-foreground">Ficha</Kind>}
				title={
					<Link
						to="/$clinic/pacientes/$patientId/fichas/$formId"
						params={{ clinic, patientId, formId: form.id }}
						className="underline underline-offset-4"
					>
						Ficha de saúde concluída
					</Link>
				}
			>
				<p className="wrap-anywhere">{formText(form)}</p>
			</Row>
		);
	}
	if (item.of === "teeth") {
		return (
			<Row
				date={date}
				badge={
					<Kind colors="bg-status-partial text-status-partial-foreground">Dentes</Kind>
				}
				title={
					<Link
						to="/$clinic/pacientes/$patientId"
						params={{ clinic, patientId }}
						search={{ tab: "odontograma" }}
						className="underline underline-offset-4"
					>
						Odontograma
					</Link>
				}
			>
				<ul className="flex flex-col gap-0.5">
					{toothLines(item.teeth.marks).map((line) => (
						<li key={line} className="wrap-anywhere">
							{line}
						</li>
					))}
				</ul>
			</Row>
		);
	}
	if (item.of === "appointment") {
		return (
			<Row
				date={date}
				badge={
					<Kind colors="bg-status-open text-status-open-foreground">Atendimento</Kind>
				}
				title={
					<AppointmentLink clinic={clinic} appointmentId={item.appointment.id}>
						{item.appointment.procedureName ?? "Atendimento"}
					</AppointmentLink>
				}
			>
				<p className="text-muted-foreground">Sem anotação clínica.</p>
			</Row>
		);
	}
	return (
		<Row
			date={date}
			badge={
				<Kind colors="bg-status-scheduled text-status-scheduled-foreground">
					Retorno
				</Kind>
			}
			title={FOLLOW_UP_STATUS_LABELS[item.followUp.status]}
		>
			{item.date && item.date > today ? (
				<p className="text-muted-foreground">Encerrado antes da data prevista.</p>
			) : null}
			{item.followUp.notes ? (
				<p className="whitespace-pre-wrap wrap-anywhere">{item.followUp.notes}</p>
			) : null}
		</Row>
	);
}

/**
 * What was marked in a day: one line for each mark, and the teeth that came or
 * went together, which may be the whole mouth.
 */
function toothLines(marks: readonly ToothMark[]): string[] {
	const others = marks
		.filter((mark) => !isPresence(mark.condition))
		.map((mark) => {
			const kind = MARK_KIND_LABELS[mark.kind].toLowerCase();
			return `Dente ${mark.tooth}: ${markText(mark)}, ${kind}`;
		});
	const together = (condition: ToothCondition, label: string) => {
		const teeth = marks.filter((mark) => mark.condition === condition);
		const numbers = [...new Set(teeth.map((mark) => mark.tooth))].sort((a, b) => a - b);
		return numbers.length > 0 ? [`${label}: ${numbers.join(", ")}`] : [];
	};
	return [
		...new Set(others),
		...together("erupted", CONDITIONS.erupted.label),
		...together("missing", CONDITIONS.missing.label),
	];
}

/** "Respondida por Mãe Teste (mãe). 3 respostas mudaram desde 10/03/2026." */
function formText({ respondent, previous }: HealthFormSummary): string {
	const answered = `Respondida por ${respondentText(respondent)}.`;
	if (!previous) return answered;
	const count = previous.changes.length + (previous.hasPrivateChange ? 1 : 0);
	const changed =
		count === 0 ? "Nada mudou" : counted(count, "resposta mudou", "respostas mudaram");
	return `${answered} ${changed} desde ${formatDate(previous.date)}.`;
}

function AppointmentLink({
	clinic,
	appointmentId,
	children,
}: {
	clinic: string;
	appointmentId: string;
	children: ReactNode;
}) {
	return (
		<Link
			to="/$clinic/atendimentos/$appointmentId"
			params={{ clinic, appointmentId }}
			preload={false}
			className="underline underline-offset-4"
		>
			{children}
		</Link>
	);
}

function Kind({ colors, children }: { colors: string; children: string }) {
	return (
		<Badge variant="ghost" className={colors}>
			{children}
		</Badge>
	);
}

function Row({
	date,
	title,
	badge,
	children,
}: {
	date: string;
	title: ReactNode;
	badge: ReactNode;
	children: ReactNode;
}) {
	return (
		<li className="grid gap-1 py-4 sm:grid-cols-[7rem_minmax(0,1fr)] sm:gap-4">
			<span className="text-sm text-muted-foreground tabular-nums sm:pt-0.5">
				{date}
			</span>
			<div className="flex min-w-0 flex-col gap-1">
				<div className="flex flex-wrap items-center gap-2">
					<h3 className="font-medium wrap-anywhere">{title}</h3>
					{badge}
				</div>
				{children}
			</div>
		</li>
	);
}
