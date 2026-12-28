import { Link, useRouter } from "@tanstack/react-router";
import { type FormEvent, useRef, useState } from "react";
import {
	NOTE_LABEL,
	useNoteDialogs,
} from "../../../../components/clinical-note-dialogs.tsx";
import { ClinicalNoteText } from "../../../../components/clinical-note-text.tsx";
import { FieldErrorsProvider, FormField } from "../../../../components/form-field.tsx";
import { FormRefusal } from "../../../../components/form-refusal.tsx";
import { LimitedTextarea } from "../../../../components/limited-field.tsx";
import { Button } from "../../../../components/ui/button.tsx";
import { useClinicOptions } from "../../../../components/use-clinic.ts";
import { useDirtyGuard } from "../../../../components/use-dirty-guard.ts";
import { SAVE_FAILED } from "../../../../components/use-one-tap.ts";
import { useRefusal } from "../../../../components/use-refusal.ts";
import { useSaved } from "../../../../components/use-saved.ts";
import type { IsoDate } from "../../../../core/domain/dates.ts";
import { newId } from "../../../../core/domain/id.ts";
import { TEXT_LIMITS } from "../../../../core/domain/text.ts";
import type { ClinicalNoteView } from "../../../../core/use-cases/clinical-notes.ts";
import { inTime, NO_ANSWER } from "../../../../lib/in-time.ts";
import { failureText } from "../../../../lib/session-gate.ts";
import { writeNote } from "../../../../server/clinical-notes.functions.ts";

/**
 * "Anotação clínica" of an appointment: the note, or the field to write it.
 * When someone else writes the note meanwhile, both show: what was typed here
 * stays until its author copies or discards it.
 */
export function AppointmentNote({
	clinic,
	appointmentId,
	patientId,
	date,
	note,
}: {
	clinic: string;
	appointmentId: string;
	patientId: string | null;
	/** The day of the appointment: before it there is nothing to write down. */
	date: IsoDate;
	note: ClinicalNoteView | null;
}) {
	const dialogs = useNoteDialogs(clinic);
	const { today } = useClinicOptions();
	const [typing, setTyping] = useState(false);
	const heading = useRef<HTMLHeadingElement>(null);
	const focusHeading = () => heading.current?.focus({ preventScroll: true });
	return (
		<section
			aria-labelledby="appointment-note-title"
			className="flex flex-col gap-3 rounded-lg border p-4"
		>
			<h2
				id="appointment-note-title"
				ref={heading}
				tabIndex={-1}
				className="font-medium outline-none"
			>
				Anotação clínica
			</h2>
			{note ? <ClinicalNoteText note={note} actions={dialogs} /> : null}
			{!note && date > today ? (
				<p className="text-sm text-muted-foreground">
					Este atendimento ainda não aconteceu. A anotação é escrita a partir do dia
					dele.
				</p>
			) : null}
			{typing || (!note && date <= today) ? (
				<NewAppointmentNote
					clinic={clinic}
					appointmentId={appointmentId}
					alreadyNoted={note !== null}
					dirty={typing}
					onDirty={setTyping}
					onDone={focusHeading}
				/>
			) : null}
			{patientId && date <= today ? (
				<div className="border-t pt-3">
					<Button size="sm" variant="outline" asChild>
						<Link
							to="/$clinic/pacientes/$patientId"
							params={{ clinic, patientId }}
							search={{ tab: "odontograma", dia: date }}
						>
							Marcar dentes
						</Link>
					</Button>
				</div>
			) : null}
			{dialogs.dialogs}
		</section>
	);
}

function NewAppointmentNote({
	clinic,
	appointmentId,
	alreadyNoted,
	dirty,
	onDirty,
	onDone,
}: {
	clinic: string;
	appointmentId: string;
	/** Someone else wrote the note while this one was being typed. */
	alreadyNoted: boolean;
	dirty: boolean;
	onDirty: (dirty: boolean) => void;
	/** The field gives way to the note: the focus needs somewhere to go. */
	onDone: () => void;
}) {
	const router = useRouter();
	const saved = useSaved();
	const [id] = useState(() => newId());
	const [pending, setPending] = useState(false);
	const field = useRef<HTMLFormElement>(null);
	const refusal = useRefusal(field);
	/** Set synchronously: two taps in the same tick must not save twice. */
	const submitting = useRef(false);
	useDirtyGuard(dirty);

	async function send(text: string): Promise<string | null> {
		const input = { about: "appointment", id, appointmentId, text } as const;
		const result = await inTime(writeNote({ data: { clinicSlug: clinic, input } }));
		if (result === "timeout") return NO_ANSWER;
		if (!result.ok) {
			// It may be someone else's note: bring it in, beside what was typed.
			await router.invalidate({ sync: true });
			return result.message;
		}
		await saved("Anotação salva.");
		onDirty(false);
		onDone();
		return null;
	}

	async function onSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (submitting.current || refusal.refuseInvalid()) return;
		submitting.current = true;
		setPending(true);
		const text = String(new FormData(event.currentTarget).get("text") ?? "");
		const problem = await send(text).catch((error) => failureText(error, SAVE_FAILED));
		submitting.current = false;
		setPending(false);
		if (problem === null) return refusal.clear();
		refusal.refuse({ error: problem });
		field.current?.querySelector("textarea")?.focus();
	}

	return (
		<form
			ref={field}
			method="post"
			noValidate
			onSubmit={onSubmit}
			onChange={(event) => refusal.edited(event.target)}
			className="flex flex-col gap-3"
		>
			<FieldErrorsProvider value={refusal.fieldErrors}>
				<FormField label={NOTE_LABEL} htmlFor="appointment-note">
					<LimitedTextarea
						id="appointment-note"
						name="text"
						className="min-h-28"
						required
						data-missing="Escreva a anotação."
						readOnly={pending}
						limit={TEXT_LIMITS.clinicalNote}
						onChange={(event) => onDirty(event.target.value.trim() !== "")}
					/>
				</FormField>
			</FieldErrorsProvider>
			{alreadyNoted && !pending ? (
				<div role="alert" className="flex flex-col items-start gap-2 text-sm">
					<p className="text-destructive">
						Outra tela salvou a anotação acima enquanto você escrevia, e o seu texto não
						foi salvo. Copie o que faltar para ela e depois descarte o seu.
					</p>
					<Button
						type="button"
						size="sm"
						variant="outline"
						onClick={() => {
							onDirty(false);
							onDone();
						}}
					>
						Descartar meu texto
					</Button>
				</div>
			) : null}
			{alreadyNoted ? null : <FormRefusal refusal={refusal} pending={pending} />}
			<div
				className="flex flex-wrap items-center gap-3"
				hidden={alreadyNoted && !pending}
			>
				<Button type="submit" size="sm" aria-disabled={pending}>
					{pending ? "Salvando…" : "Salvar anotação"}
				</Button>
				<span className="text-sm text-muted-foreground">
					Pode ser alterada até o fim do dia; depois, só complementada.
				</span>
			</div>
		</form>
	);
}
