import { formatDate, type IsoDate } from "../core/domain/dates.ts";
import type {
	ClinicalNoteView,
	WrittenText,
} from "../core/use-cases/clinical-notes.ts";
import {
	type NoteDialogs,
	WRITTEN_NAMES,
	type WrittenKind,
} from "./clinical-note-dialogs.tsx";
import { MoreText } from "./more-text.tsx";
import { Button } from "./ui/button.tsx";

/** "Escrita em 15/03/2027 por Pessoa Teste"; the name goes when the account does. */
function signature(verb: string, text: WrittenText): string {
	const { writtenOn, authorName, editedBy } = text;
	const when = `${verb} em ${formatDate(writtenOn)}`;
	const written = authorName ? `${when} por ${authorName}` : when;
	if (!editedBy) return written;
	return `${written}, texto alterado por ${editedBy.name ?? "outra pessoa"}`;
}

/**
 * A clinical note as it is read: the text, who wrote it and when, and its
 * complements. On the day it was written it can be edited or deleted; from
 * the next day on it only takes complements.
 *
 * `isShort`: among others, a long text is held to its first lines, with "Ver mais".
 *
 * Example: `<ClinicalNoteText note={note} actions={useNoteDialogs(clinic)} />`.
 */
export function ClinicalNoteText({
	note,
	actions,
	isShort = false,
}: {
	note: ClinicalNoteView;
	actions: NoteDialogs;
	isShort?: boolean;
}) {
	return (
		<div className="flex flex-col gap-3">
			<Written
				text={note}
				verb="Escrita"
				kind="note"
				date={note.date}
				actions={actions}
				isShort={isShort}
			/>
			{note.complements.length > 0 ? (
				<ul className="flex flex-col gap-3">
					{note.complements.map((complement) => (
						<li key={complement.id} className="border-l-2 border-primary pl-3">
							<Written
								text={complement}
								verb="Complemento"
								kind="complement"
								date={complement.writtenOn}
								actions={actions}
								isShort={isShort}
							/>
						</li>
					))}
				</ul>
			) : null}
			{note.editable ? null : (
				<div>
					<Button
						size="sm"
						variant="outline"
						aria-label={`Complementar anotação de ${formatDate(note.date)}`}
						onClick={() => actions.complement(note.id)}
					>
						Complementar
					</Button>
				</div>
			)}
		</div>
	);
}

function Written({
	text,
	verb,
	kind,
	date,
	actions,
	isShort,
}: {
	text: WrittenText;
	verb: string;
	kind: WrittenKind;
	/** Tells the buttons of one note from those of another, for screen readers. */
	date: IsoDate;
	actions: NoteDialogs;
	isShort: boolean;
}) {
	const name = `${WRITTEN_NAMES[kind]} de ${formatDate(date)}`;
	return (
		<div className="flex min-w-0 flex-col gap-1">
			{isShort ? (
				<MoreText lines={8} about={name} className="whitespace-pre-wrap">
					{text.text}
				</MoreText>
			) : (
				<p className="whitespace-pre-wrap wrap-anywhere">{text.text}</p>
			)}
			<p className="text-sm wrap-anywhere text-muted-foreground">
				{signature(verb, text)}
			</p>
			{text.editable ? (
				<div className="mt-1 flex flex-wrap gap-2">
					<Button
						size="sm"
						variant="outline"
						aria-label={`Editar ${name}`}
						onClick={() => actions.edit(text, kind)}
					>
						Editar
					</Button>
					<Button
						size="sm"
						variant="ghost"
						aria-label={`Excluir ${name}`}
						onClick={() => actions.remove(text, kind, date)}
					>
						Excluir
					</Button>
				</div>
			) : null}
		</div>
	);
}
