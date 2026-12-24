import { type Question, type Questionnaire, questionsOf } from "./questionnaire.ts";

/**
 * The answers of a form, by question or detail id: a text, or the ids of the
 * options marked. A question left out was not answered, which is not a "Não".
 *
 * Example: `{ under_care: ["yes"], under_care_why: "Asma" }`.
 */
export type Answers = Record<string, string | string[]>;

/** The options marked in a question, by id. */
export function markedOptions(answers: Answers, questionId: string): string[] {
	const answer = answers[questionId];
	return Array.isArray(answer) ? answer : [];
}

/** A text answered, or "" when it was not. */
export function textOf(answers: Answers, id: string): string {
	const answer = answers[id];
	return typeof answer === "string" ? answer : "";
}

/** Whether the question is asked, given the earlier answers. */
export function isAsked(question: Question, answers: Answers): boolean {
	const { showIf } = question;
	return !showIf || markedOptions(answers, showIf.question).includes(showIf.option);
}

export function isAnswered(question: Question, answers: Answers): boolean {
	return question.kind === "text"
		? textOf(answers, question.id).trim() !== ""
		: markedOptions(answers, question.id).length > 0;
}

/** The questions asked and not answered. */
export function unanswered(
	questions: readonly Question[],
	answers: Answers,
): Question[] {
	return questions.filter(
		(question) => isAsked(question, answers) && !isAnswered(question, answers),
	);
}

/**
 * The options marked after a tap on one: a second tap clears it, "one" keeps a
 * single option and an exclusive one ("Nenhuma") stands alone.
 *
 * Example: `toggledOptions(question, ["asthma"], "none")` → `["none"]`.
 */
export function toggledOptions(
	question: Question,
	marked: readonly string[],
	optionId: string,
): string[] {
	if (marked.includes(optionId)) return marked.filter((id) => id !== optionId);
	const isExclusive = (id: string) =>
		question.options.some((option) => option.id === id && option.exclusive);
	if (question.kind === "one" || isExclusive(optionId)) return [optionId];
	return [...marked.filter((id) => !isExclusive(id)), optionId];
}

/** The marked options in the catalog's order; null when they cannot go together. */
function checkedOptions(
	question: Question,
	answer: string | string[],
): string[] | null {
	if (!Array.isArray(answer)) return null;
	const marked = question.options.filter((option) => answer.includes(option.id));
	if (marked.length !== new Set(answer).size) return null;
	const mustBeAlone =
		question.kind === "one" || marked.some((option) => option.exclusive);
	if (mustBeAlone && marked.length > 1) return null;
	return marked.map((option) => option.id);
}

function keepText(from: Answers, id: string, to: Answers): boolean {
	const answer = from[id];
	if (answer === undefined) return true;
	if (typeof answer !== "string") return false;
	if (answer.trim() !== "") to[id] = answer.trim();
	return true;
}

/**
 * The answers as they are stored: blanks are left out, and so is what is no
 * longer asked (a "Qual?" whose "Sim" became "Não"). Null when something is
 * not of the questionnaire: an unknown id or option, or options that exclude
 * each other.
 *
 * Example: `cleanAnswers(v1, { under_care: ["no"], under_care_why: "Asma" })`
 * → `{ under_care: ["no"] }`.
 */
export function cleanAnswers(
	questionnaire: Questionnaire,
	received: Answers,
): Answers | null {
	const questions = questionsOf(questionnaire);
	const known = new Set(
		questions.flatMap(({ id, details }) => [id, ...details.map((each) => each.id)]),
	);
	if (Object.keys(received).some((id) => !known.has(id))) return null;

	const clean: Answers = {};
	for (const question of questions) {
		// Earlier answers are clean by now: a question may depend on them.
		if (!isAsked(question, clean)) continue;
		if (question.kind === "text") {
			if (!keepText(received, question.id, clean)) return null;
			continue;
		}
		const marked = checkedOptions(question, received[question.id] ?? []);
		if (marked === null) return null;
		if (marked.length > 0) clean[question.id] = marked;
		for (const detail of question.details) {
			if (!marked.includes(detail.when)) continue;
			if (!keepText(received, detail.id, clean)) return null;
		}
	}
	return clean;
}

/**
 * The answers of a form read on a newer questionnaire: a question or option it
 * no longer has is left out, and the rest is kept.
 *
 * Example: `carriedAnswers(CURRENT_QUESTIONNAIRE, previous.answers)`.
 */
export function carriedAnswers(questionnaire: Questionnaire, from: Answers): Answers {
	const kept: Answers = {};
	for (const question of questionsOf(questionnaire)) {
		if (question.kind === "text") {
			keepText(from, question.id, kept);
			continue;
		}
		const known = question.options.map((option) => option.id);
		const marked = markedOptions(from, question.id).filter((id) => known.includes(id));
		if (checkedOptions(question, marked) === null) continue;
		kept[question.id] = marked;
		for (const detail of question.details) keepText(from, detail.id, kept);
	}
	return cleanAnswers(questionnaire, kept) ?? {};
}

/** The label of the first text longer than `limit`, or null when all fit. */
export function tooLongAnswer(
	questionnaire: Questionnaire,
	answers: Answers,
	limit: number,
): string | null {
	const texts = questionsOf(questionnaire).flatMap((question) => [
		question,
		...question.details.map(({ id, label }) => ({
			id,
			label: `${question.label} ${label}`,
		})),
	]);
	return texts.find(({ id }) => textOf(answers, id).length > limit)?.label ?? null;
}

export interface DescribedAnswer {
	/** The text, or the labels of the options marked; null when not answered. */
	main: string | null;
	/** What was added to it ("Amendoim", "Série: 1º ano"). */
	details: string[];
}

/**
 * An answer in words, for the page, the paper and the comparisons.
 *
 * Example: `{ main: "Rinite, Alimento", details: ["Qual alimento: Amendoim"] }`.
 */
export function describeAnswer(question: Question, answers: Answers): DescribedAnswer {
	if (question.kind === "text") {
		return { main: textOf(answers, question.id) || null, details: [] };
	}
	const marked = markedOptions(answers, question.id);
	const labels = question.options
		.filter((option) => marked.includes(option.id))
		.map((option) => option.label);
	const details = question.details
		.filter((detail) => marked.includes(detail.when) && textOf(answers, detail.id))
		.map((detail) => {
			const text = textOf(answers, detail.id);
			return detail.prefix ? `${detail.prefix}: ${text}` : text;
		});
	return { main: labels.join(", ") || null, details };
}

export const NOT_ANSWERED = "Não respondido";

export interface AnswerChange {
	questionId: string;
	label: string;
	from: string;
	to: string;
}

function inOneLine(question: Question, answers: Answers): string {
	const { main, details } = describeAnswer(question, answers);
	return main === null ? NOT_ANSWERED : [main, ...details].join(" · ");
}

/**
 * What changed from one form to the next, question by question, each read on
 * its own questionnaire. Only what the current form asks is compared: a
 * question of a newer questionnaire was not answered before, and one no longer
 * asked ("A mamadeira é adoçada?" once there is no bottle) is left out.
 *
 * Example: `[{ label: "Range os dentes durante a noite?", from: "Não", to: "Sim" }]`.
 */
export function changedAnswers(
	previous: { questionnaire: Questionnaire; answers: Answers },
	current: { questionnaire: Questionnaire; answers: Answers },
): AnswerChange[] {
	const before = new Map(
		questionsOf(previous.questionnaire).map((question) => [question.id, question]),
	);
	return questionsOf(current.questionnaire).flatMap((question) => {
		if (!isAsked(question, current.answers)) return [];
		const old = before.get(question.id);
		const from = old ? inOneLine(old, previous.answers) : NOT_ANSWERED;
		const to = inOneLine(question, current.answers);
		if (from === to) return [];
		return [{ questionId: question.id, label: question.label, from, to }];
	});
}
