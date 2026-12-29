import { searchKey } from "../text.ts";
import { type Answers, markedOptions, textOf, unanswered } from "./answers.ts";
import { type Questionnaire, questionsOf } from "./questionnaire.ts";

/** Allergies that say nothing about the treatment, and so are no alert. */
const HARMLESS_ALLERGIES = ["rhinitis"];

/** Answers typed to "Houve algum problema?" that mean there was none. */
const NO_PROBLEM = [
	"nao",
	"nao houve",
	"nao teve",
	"nenhum",
	"nenhum problema",
	"nada",
	"sem problema",
	"sem problemas",
	"tudo bem",
];

/** The questions behind the alerts, by the name to say when one was not answered. */
const ALERT_QUESTIONS: Record<string, string> = {
	drug_allergy: "alergia a remédio",
	allergies: "outras alergias",
	bleeding: "hemorragia",
	anesthesia: "anestesia",
	conditions: "doenças",
	special_needs: "necessidades especiais",
};

/**
 * Questions whose answers stay in the form, off the screens others may see
 * (alerts and lists of what changed).
 */
export const PRIVATE_QUESTIONS: readonly string[] = ["contagious"];

/**
 * What the alerts cannot speak for: their questions left without an answer.
 * No alert is only good news when this is empty.
 *
 * Example: `unansweredAlerts(v1, {})` → `["alergia a remédio", ...]`.
 */
export function unansweredAlerts(
	questionnaire: Questionnaire,
	answers: Answers,
): string[] {
	const left = unanswered(questionsOf(questionnaire), answers).map(({ id }) => id);
	return Object.entries(ALERT_QUESTIONS)
		.filter(([id]) => left.includes(id))
		.map(([, name]) => name);
}

/**
 * What whoever treats the child must know before anything else, from a form's
 * answers, the most serious kind first: medicines, other allergies, bleeding,
 * trouble with anesthesia, conditions and special needs.
 *
 * Rhinitis is left out, to keep the list short enough to be read. A contagious
 * disease is left out on purpose too: the alerts stay on a screen that others
 * may see, and the precautions are the same for every patient; it is in the
 * form.
 *
 * Example: `healthAlerts(v1, { drug_allergy: ["yes"], drug_allergy_what:
 * "Amoxicilina" })` → `["Alergia: Amoxicilina"]`.
 */
export function healthAlerts(questionnaire: Questionnaire, answers: Answers): string[] {
	const alerts: string[] = [];
	const isYes = (question: string) => markedOptions(answers, question).includes("yes");
	if (isYes("drug_allergy")) {
		alerts.push(`Alergia: ${textOf(answers, "drug_allergy_what") || "medicamento"}`);
	}
	for (const { id, name } of namedOptions(questionnaire, answers, "allergies")) {
		if (HARMLESS_ALLERGIES.includes(id)) continue;
		alerts.push(`Alergia: ${name}`);
	}
	if (isYes("bleeding")) alerts.push("Hemorragia após ferimento ou cirurgia");
	const anesthesia = textOf(answers, "anesthesia_issue");
	if (anesthesia && !NO_PROBLEM.includes(searchKey(anesthesia))) {
		alerts.push(`Anestesia: ${anesthesia}`);
	}
	for (const { name, isTyped } of namedOptions(questionnaire, answers, "conditions")) {
		// What was typed under "Outra" says nothing by itself of what it is.
		if (!isTyped) alerts.push(name);
		else if (!alerts.includes(name)) alerts.push(`Doença: ${name}`);
	}
	for (const { name } of namedOptions(questionnaire, answers, "special_needs")) {
		alerts.push(`Necessidade especial: ${name}`);
	}
	// The same thing typed under two questions is one alert.
	return [...new Set(alerts)];
}

/** The options marked in a question, each by what was typed for it or by its label. */
function namedOptions(
	questionnaire: Questionnaire,
	answers: Answers,
	questionId: string,
): { id: string; name: string; isTyped: boolean }[] {
	const question = questionsOf(questionnaire).find((each) => each.id === questionId);
	const marked = markedOptions(answers, questionId);
	return (question?.options ?? [])
		.filter((option) => marked.includes(option.id) && !option.exclusive)
		.map(({ id, label }) => {
			const detail = question?.details.find((each) => each.when === id);
			const typed = detail ? textOf(answers, detail.id) : "";
			return { id, name: typed || label, isTyped: typed !== "" };
		});
}
