import { QUESTIONNAIRE_V1 } from "./questionnaire-v1.ts";

/*
 * The health form's questionnaire: what is asked, in what order and with which
 * options. The same catalog draws the form, the page, the paper and the alerts.
 *
 * Forms keep the ids and the version they were answered on, never the labels.
 * A version in use never changes: a new text, option or question is a new
 * version, so an old form is always read as it was asked.
 */

export interface AnswerOption {
	id: string;
	label: string;
	/** Rules the others out ("Nenhuma"): never marked together with another. */
	exclusive?: boolean;
}

/** A text asked only when an option of the question is marked ("Qual?"). */
export interface Detail {
	id: string;
	label: string;
	/** The option that asks for it. */
	when: string;
	/** Named before the text when shown ("Série: 1º ano"); absent, the text says it all. */
	prefix?: string;
}

export interface Question {
	id: string;
	label: string;
	/** The number it has in the clinic's paper form. */
	number?: number;
	/** "text": a free text; "one": one option at most; "many": any number of them. */
	kind: "text" | "one" | "many";
	options: readonly AnswerOption[];
	details: readonly Detail[];
	/** Asked only when that option of an earlier question is marked. */
	showIf?: { question: string; option: string };
}

export interface QuestionSection {
	id: string;
	title: string;
	questions: readonly Question[];
}

export interface Questionnaire {
	version: number;
	sections: readonly QuestionSection[];
}

/** The version new forms are answered on. */
export const CURRENT_QUESTIONNAIRE: Questionnaire = QUESTIONNAIRE_V1;

const VERSIONS: readonly Questionnaire[] = [QUESTIONNAIRE_V1];

/**
 * The questionnaire a form was answered on.
 *
 * Example: `questionnaireOf(form.questionnaireVersion).sections`.
 */
export function questionnaireOf(version: number): Questionnaire {
	const found = VERSIONS.find((questionnaire) => questionnaire.version === version);
	if (!found) throw new Error(`Unknown questionnaire version ${version}.`);
	return found;
}

/** Every question of a questionnaire, in order. */
export function questionsOf(questionnaire: Questionnaire): Question[] {
	return questionnaire.sections.flatMap((section) => section.questions);
}
