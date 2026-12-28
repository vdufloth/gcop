import { Link } from "@tanstack/react-router";
import { URGENCY_TEXT } from "../../../components/follow-up-list.tsx";
import {
	LinkedRow,
	NAME_CELL,
	RecordHead,
	RecordTable,
	rowLinkProps,
	STACKED_CELL,
	TEXT_CELL,
	UnderName,
	WIDE_ONLY,
} from "../../../components/record-table.tsx";
import { InactiveBadge } from "../../../components/status-badge.tsx";
import { TableCell } from "../../../components/ui/table.tsx";
import { WideOrStacked } from "../../../components/wide-table.tsx";
import { formatDate, type IsoDate } from "../../../core/domain/dates.ts";
import { ageText } from "../../../core/domain/patient.ts";
import { formatPhone } from "../../../core/domain/phone.ts";
import type { PatientListItem } from "../../../core/use-cases/patients.ts";
import {
	nextFollowUpParts,
	nextFollowUpText,
	patientListDetails,
} from "./-patient-labels.ts";

interface PatientRowsProps {
	clinic: string;
	patients: PatientListItem[];
	/** The clinic's today, for the ages. */
	today: IsoDate;
}

/**
 * The patients of the registry list: cards on phones, a table from `md` on.
 *
 * Example: `<PatientRows clinic={clinic} patients={list.patients} today={today} />`.
 */
export function PatientRows(props: PatientRowsProps) {
	return (
		<WideOrStacked
			breakpoint="md"
			wide={<PatientTable {...props} />}
			stacked={<PatientCards {...props} />}
		/>
	);
}

/** On a tablet the dates take only what they need: the room goes to the names. */
const DATE_CELL = "max-lg:w-px";

/**
 * Name (and "Inativo"), guardian, WhatsApp, birth date with the age, latest
 * appointment and next follow-up; the whole row opens the ficha, its link is
 * the name. On a tablet held upright the WhatsApp goes under the guardian.
 */
function PatientTable({ clinic, patients, today }: PatientRowsProps) {
	return (
		<RecordTable
			label="Pacientes"
			head={
				<>
					<RecordHead>Nome</RecordHead>
					<RecordHead>Responsável</RecordHead>
					<RecordHead className={WIDE_ONLY}>WhatsApp</RecordHead>
					<RecordHead className={DATE_CELL}>Nascimento</RecordHead>
					<RecordHead className={DATE_CELL}>Últ. atendimento</RecordHead>
					<RecordHead className={DATE_CELL}>Próximo retorno</RecordHead>
				</>
			}
		>
			{patients.map((patient) => (
				<LinkedRow key={patient.id}>
					<TableCell className={NAME_CELL}>
						<span className="flex flex-wrap items-center gap-2">
							<Link
								{...rowLinkProps}
								to="/$clinic/pacientes/$patientId"
								params={{ clinic, patientId: patient.id }}
								preload={false}
								className="min-w-0 font-medium wrap-anywhere underline-offset-4 hover:underline"
							>
								{patient.name}
							</Link>
							<InactiveBadge active={patient.active} />
						</span>
					</TableCell>
					<TableCell className={TEXT_CELL}>
						{patient.guardianName ?? "—"}
						{patient.guardianPhone ? (
							<UnderName className="tabular-nums">
								{formatPhone(patient.guardianPhone)}
							</UnderName>
						) : null}
					</TableCell>
					<TableCell className={`tabular-nums ${WIDE_ONLY}`}>
						{patient.guardianPhone ? formatPhone(patient.guardianPhone) : "—"}
					</TableCell>
					<TableCell className={STACKED_CELL}>
						<BirthDate birthDate={patient.birthDate} today={today} />
					</TableCell>
					<TableCell className="tabular-nums">
						{patient.lastAppointment ? formatDate(patient.lastAppointment) : "—"}
					</TableCell>
					<TableCell className={STACKED_CELL}>
						<NextFollowUp patient={patient} />
					</TableCell>
				</LinkedRow>
			))}
		</RecordTable>
	);
}

/** The birth date, with the age on a line of its own. */
function BirthDate({
	birthDate,
	today,
}: {
	birthDate: IsoDate | null;
	today: IsoDate;
}) {
	if (birthDate === null) return "—";
	const age = ageText(birthDate, today);
	return (
		<>
			<span className="block whitespace-nowrap">{formatDate(birthDate)}</span>
			{age ? <span className="block text-muted-foreground">({age})</span> : null}
		</>
	);
}

/**
 * The next follow-up in the colour of its urgency, with how far it is on a
 * line of its own; the words say it too.
 */
function NextFollowUp({ patient }: { patient: PatientListItem }) {
	const parts = nextFollowUpParts(patient.nextFollowUp);
	if (parts === null || patient.nextFollowUp === null) return "—";
	return (
		<span className={URGENCY_TEXT[patient.nextFollowUp.urgency]}>
			<span className="block whitespace-nowrap">{parts.date}</span>
			{parts.when ? <span className="block">{parts.when}</span> : null}
		</span>
	);
}

/** Name, guardian and WhatsApp (or birth date), and the latest and next visits. */
function PatientCards({ clinic, patients, today }: PatientRowsProps) {
	return (
		<ul className="divide-y rounded-lg border">
			{patients.map((patient) => {
				const details = patientListDetails(patient, today);
				return (
					<li key={patient.id}>
						<Link
							to="/$clinic/pacientes/$patientId"
							params={{ clinic, patientId: patient.id }}
							preload={false}
							className="flex min-h-14 flex-col justify-center gap-0.5 px-4 py-2 hover:bg-accent"
						>
							<span className="flex min-w-0 flex-wrap items-center gap-2 font-medium">
								<span className="min-w-0 break-words">{patient.name}</span>
								<InactiveBadge active={patient.active} />
							</span>
							{details ? (
								<span className="text-sm break-words text-muted-foreground">
									{details}
								</span>
							) : null}
							<VisitsLine patient={patient} />
						</Link>
					</li>
				);
			})}
		</ul>
	);
}

function VisitsLine({ patient }: { patient: PatientListItem }) {
	const next = nextFollowUpText(patient.nextFollowUp);
	if (patient.lastAppointment === null && next === null) return null;
	return (
		<span className="text-sm break-words text-muted-foreground">
			{patient.lastAppointment ? (
				<span>Último atendimento {formatDate(patient.lastAppointment)}</span>
			) : null}
			{patient.lastAppointment && next ? " · " : null}
			{next && patient.nextFollowUp ? (
				<span className={URGENCY_TEXT[patient.nextFollowUp.urgency]}>
					Próximo retorno {next}
				</span>
			) : null}
		</span>
	);
}
