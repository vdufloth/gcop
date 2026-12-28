import { type ReactNode, useState } from "react";
import { formatDate, type IsoDate } from "../core/domain/dates.ts";
import { newId } from "../core/domain/id.ts";
import { excerpt, TEXT_LIMITS } from "../core/domain/text.ts";
import type { AddNoteInput, WrittenText } from "../core/use-cases/clinical-notes.ts";
import type { ActionResult } from "../server/action.ts";
import { removeNote, saveNote, writeNote } from "../server/clinical-notes.functions.ts";
import { ConfirmDialog } from "./confirm-dialog.tsx";
import { FormDialog, failureOf, type SubmitOutcome } from "./form-dialog.tsx";
import { FormField } from "./form-field.tsx";
import { FormInput } from "./form-input.tsx";
import { LimitedTextarea } from "./limited-field.tsx";
import { useClinicOptions } from "./use-clinic.ts";
import { useSaved } from "./use-saved.ts";

/** A note or a complement to one: what the dialogs and the buttons call it. */
export type WrittenKind = "note" | "complement";

export const WRITTEN_NAMES: Record<WrittenKind, string> = {
	note: "anotação",
	complement: "complemento",
};

type Open =
	| { kind: "visit"; patientId: string }
	| { kind: "complement"; noteId: string }
	| { kind: "edit"; note: WrittenText; of: WrittenKind }
	| { kind: "delete"; note: WrittenText; of: WrittenKind; date: IsoDate }
	| null;

export interface NoteDialogs {
	/** "Nova anotação", about a visit without an appointment. */
	addVisit: (patientId: string) => void;
	complement: (noteId: string) => void;
	edit: (note: WrittenText, of: WrittenKind) => void;
	/** `date`: the day it is about, as the list shows it. */
	remove: (note: WrittenText, of: WrittenKind, date: IsoDate) => void;
	/** Render this once in the screen. */
	dialogs: ReactNode;
}

/** What the screen says once a change went through. */
const DONE: Record<WrittenKind, { saved: string; deleted: string }> = {
	note: { saved: "Anotação salva.", deleted: "Anotação excluída." },
	complement: { saved: "Complemento salvo.", deleted: "Complemento excluído." },
};

/** What the note is for, on every field where one is written. */
export const NOTE_LABEL = "O que foi feito, conduta e orientações";

/**
 * State and wiring of the clinical note dialogs, for any screen that shows
 * notes: which one is open, reloading after a change and the toast.
 *
 * Example: `const notes = useNoteDialogs(clinic);` then `<ClinicalNoteText
 * actions={notes} … />` and `{notes.dialogs}`.
 */
export function useNoteDialogs(clinic: string): NoteDialogs {
	const saved = useSaved();
	const [open, setOpen] = useState<Open>(null);
	const props = { clinic, onClose: () => setOpen(null), onSaved: saved };
	return {
		addVisit: (patientId) => setOpen({ kind: "visit", patientId }),
		complement: (noteId) => setOpen({ kind: "complement", noteId }),
		edit: (note, of) => setOpen({ kind: "edit", note, of }),
		remove: (note, of, date) => setOpen({ kind: "delete", note, of, date }),
		dialogs: (
			<>
				{open?.kind === "visit" ? <VisitDialog {...props} {...open} /> : null}
				{open?.kind === "complement" ? <ComplementDialog {...props} {...open} /> : null}
				{open?.kind === "edit" ? <EditDialog {...props} {...open} /> : null}
				{open?.kind === "delete" ? <DeleteDialog {...props} {...open} /> : null}
			</>
		),
	};
}

const CONFLICT =
	"Esta anotação foi alterada em outra tela. Copie o seu texto antes de recarregar.";

interface NoteDialogProps {
	clinic: string;
	onClose: () => void;
	onSaved: (message: string) => Promise<void>;
}

/** Tells the screen a change was saved, or the dialog why it was not. */
async function outcomeOf(
	result: ActionResult<unknown>,
	done: () => Promise<void>,
): Promise<SubmitOutcome> {
	if (!result.ok) {
		const failure = failureOf(result, { date: "note-date", text: "note-text" });
		// Reloading drops what was typed: a clinical text is worth the warning.
		if (result.code !== "conflict") return failure;
		return { ...failure, error: CONFLICT };
	}
	await done();
	return "done";
}

function NoteText({ label, text = "" }: { label: string; text?: string }) {
	return (
		<FormField label={label} htmlFor="note-text">
			<LimitedTextarea
				id="note-text"
				name="text"
				className="min-h-36"
				required
				data-missing="Escreva o texto."
				defaultValue={text}
				limit={TEXT_LIMITS.clinicalNote}
			/>
		</FormField>
	);
}

/** A dialog that writes a new note; the id is made once, so a retry repeats it. */
function NewNoteDialog({
	clinic,
	title,
	description,
	done,
	inputOf,
	children,
	onClose,
	onSaved,
}: NoteDialogProps & {
	title: string;
	description?: string;
	done: string;
	inputOf: (form: FormData, id: string) => AddNoteInput;
	children: ReactNode;
}) {
	const [id] = useState(() => newId());
	return (
		<FormDialog
			open
			onOpenChange={(next) => (next ? undefined : onClose())}
			title={title}
			description={description}
			onSubmit={async (form) => {
				const input = inputOf(form, id);
				const result = await writeNote({ data: { clinicSlug: clinic, input } });
				return outcomeOf(result, () => onSaved(done));
			}}
		>
			{children}
		</FormDialog>
	);
}

const textIn = (form: FormData) => String(form.get("text") ?? "");

function VisitDialog({
	patientId,
	...props
}: NoteDialogProps & { kind: "visit"; patientId: string }) {
	const { today } = useClinicOptions();
	return (
		<NewNoteDialog
			{...props}
			title="Nova anotação"
			description="Para uma conversa ou visita que não foi registrada como atendimento. A de um atendimento é escrita na página dele."
			done="Anotação salva."
			inputOf={(form, id) => ({
				about: "visit",
				id,
				patientId,
				date: String(form.get("date")) as IsoDate,
				text: textIn(form),
			})}
		>
			<FormField label="Data" htmlFor="note-date">
				<FormInput
					id="note-date"
					name="date"
					type="date"
					required
					max={today}
					defaultValue={today}
				/>
			</FormField>
			<NoteText label={NOTE_LABEL} />
		</NewNoteDialog>
	);
}

function ComplementDialog({
	noteId,
	...props
}: NoteDialogProps & { kind: "complement"; noteId: string }) {
	return (
		<NewNoteDialog
			{...props}
			title="Complementar anotação"
			description="A anotação original não muda: o complemento aparece junto dela, com a data de hoje."
			done="Complemento salvo."
			inputOf={(form, id) => ({ about: "note", id, noteId, text: textIn(form) })}
		>
			<NoteText label="Complemento" />
		</NewNoteDialog>
	);
}

function EditDialog({
	clinic,
	note,
	of,
	onClose,
	onSaved,
}: NoteDialogProps & { note: WrittenText; of: WrittenKind }) {
	return (
		<FormDialog
			open
			onOpenChange={(next) => (next ? undefined : onClose())}
			title={`Editar ${WRITTEN_NAMES[of]}`}
			description="O texto pode ser alterado até o fim do dia de hoje."
			onSubmit={async (form) => {
				const input = { id: note.id, version: note.version, text: textIn(form) };
				const result = await saveNote({ data: { clinicSlug: clinic, input } });
				return outcomeOf(result, () => onSaved(DONE[of].saved));
			}}
		>
			<NoteText label={of === "note" ? NOTE_LABEL : "Complemento"} text={note.text} />
		</FormDialog>
	);
}

function DeleteDialog({
	clinic,
	note,
	of,
	date,
	onClose,
	onSaved,
}: NoteDialogProps & { note: WrittenText; of: WrittenKind; date: IsoDate }) {
	return (
		<ConfirmDialog
			open
			onOpenChange={(next) => (next ? undefined : onClose())}
			title={`Excluir ${WRITTEN_NAMES[of]}?`}
			destructive
			description={`De ${formatDate(date)}: “${excerpt(note.text)}” Só dá para excluir no dia em que foi escrita. A exclusão não pode ser desfeita.`}
			confirmLabel="Excluir"
			pendingLabel="Excluindo…"
			onConfirm={async () => {
				const result = await removeNote({
					data: { clinicSlug: clinic, input: { id: note.id } },
				});
				return outcomeOf(result, () => onSaved(DONE[of].deleted));
			}}
		/>
	);
}
