import { describe, expect, it } from "vitest";
import { healthAlerts, unansweredAlerts } from "./alerts.ts";
import {
	type Answers,
	carriedAnswers,
	changedAnswers,
	cleanAnswers,
	describeAnswer,
	toggledOptions,
	tooLongAnswer,
	unanswered,
} from "./answers.ts";
import {
	CURRENT_QUESTIONNAIRE,
	type Question,
	questionnaireOf,
	questionsOf,
} from "./questionnaire.ts";

const v1 = questionnaireOf(1);
const questions = questionsOf(v1);

function question(id: string): Question {
	const found = questions.find((each) => each.id === id);
	if (!found) throw new Error(`no question ${id}`);
	return found;
}

describe("the questionnaire in use", () => {
	it("is a known version, and an unknown one is refused", () => {
		expect(questionnaireOf(CURRENT_QUESTIONNAIRE.version)).toBe(CURRENT_QUESTIONNAIRE);
		expect(() => questionnaireOf(99)).toThrow("99");
	});

	it("asks what the paper asks: seven sections, 49 questions", () => {
		expect(v1.sections.map((section) => section.title)).toEqual([
			"Consulta",
			"Saúde geral",
			"Pré e pós-natal",
			"Padrão respiratório",
			"Saúde bucal",
			"Hábitos alimentares",
			"Aspectos psicossociais",
		]);
		expect(questions).toHaveLength(49);
	});

	it("has unique ids, and every detail and condition points to a real option", () => {
		const ids = questions.flatMap(({ id, details }) => [
			id,
			...details.map((detail) => detail.id),
		]);
		expect(new Set(ids).size).toBe(ids.length);
		for (const { id, options, details, showIf } of questions) {
			const optionIds = options.map((option) => option.id);
			expect(new Set(optionIds).size, id).toBe(optionIds.length);
			for (const detail of details) expect(optionIds, id).toContain(detail.when);
			if (!showIf) continue;
			const parent = question(showIf.question);
			expect(parent.options.map((option) => option.id)).toContain(showIf.option);
			// Answers are cleaned in order: a question depends only on an earlier one.
			expect(questions.indexOf(parent)).toBeLessThan(questions.indexOf(question(id)));
		}
	});
});

describe("toggledOptions", () => {
	it("keeps one option where only one is possible, and a second tap clears it", () => {
		expect(toggledOptions(question("under_care"), ["yes"], "no")).toEqual(["no"]);
		expect(toggledOptions(question("under_care"), ["no"], "no")).toEqual([]);
	});

	it("keeps “Nenhuma” alone", () => {
		const conditions = question("conditions");
		expect(toggledOptions(conditions, ["asthma", "anemia"], "none")).toEqual(["none"]);
		expect(toggledOptions(conditions, ["none"], "asthma")).toEqual(["asthma"]);
		expect(toggledOptions(conditions, ["asthma"], "anemia")).toEqual([
			"asthma",
			"anemia",
		]);
	});
});

describe("cleanAnswers", () => {
	it("drops blanks and what is no longer asked", () => {
		expect(
			cleanAnswers(v1, {
				reason: "  Revisão ",
				referral: "  ",
				under_care: ["no"],
				under_care_why: "Asma",
				bottle: ["no"],
				bottle_night: ["yes"],
				floss: [],
			}),
		).toEqual({ reason: "Revisão", under_care: ["no"], bottle: ["no"] });
	});

	it("keeps the options in the order of the questionnaire", () => {
		expect(cleanAnswers(v1, { conditions: ["asthma", "heart"] })).toEqual({
			conditions: ["heart", "asthma"],
		});
	});

	it.each<[string, Answers]>([
		["an unknown question", { shoe_size: "36" }],
		["an unknown option", { under_care: ["maybe"] }],
		["two options where one is possible", { under_care: ["yes", "no"] }],
		["“Nenhuma” with another", { conditions: ["none", "asthma"] }],
		["a text where options go", { under_care: "yes" }],
		["options where a text goes", { reason: ["yes"] }],
	])("refuses %s", (_case, answers) => {
		expect(cleanAnswers(v1, answers)).toBeNull();
	});
});

describe("unanswered", () => {
	it("tells not answered from “Não”, and skips what is not asked", () => {
		const left = unanswered(questions, { bottle: ["no"], bleeding: ["no"] });
		const ids = left.map((each) => each.id);
		expect(ids).toContain("floss");
		for (const id of ["bottle", "bleeding", "bottle_night"]) {
			expect(ids).not.toContain(id);
		}
	});
});

describe("describeAnswer", () => {
	it("says the options and what was added to them", () => {
		const answers = { allergies: ["rhinitis", "food"], allergy_food: "Amendoim" };
		expect(describeAnswer(question("allergies"), answers)).toEqual({
			main: "Rinite, Alimento",
			details: ["Qual alimento: Amendoim"],
		});
		expect(describeAnswer(question("bleeding"), answers).main).toBeNull();
	});
});

describe("changedAnswers", () => {
	it("lists only what is different, detail included", () => {
		const before = { grinding: ["no"], drug_allergy: ["yes"], drug_allergy_what: "A" };
		const after = {
			grinding: ["no"],
			drug_allergy: ["yes"],
			drug_allergy_what: "A e B",
			floss: ["yes"],
		};
		expect(
			changedAnswers(
				{ questionnaire: v1, answers: before },
				{ questionnaire: v1, answers: after },
			),
		).toEqual([
			{
				questionId: "drug_allergy",
				label: "É alérgico ou já teve reação anormal com algum remédio?",
				from: "Sim · A",
				to: "Sim · A e B",
			},
			{
				questionId: "floss",
				label: "Usa fio dental?",
				from: "Não respondido",
				to: "Sim",
			},
		]);
	});
});

describe("changedAnswers, on dependent questions", () => {
	it("leaves out what is no longer asked", () => {
		const ids = changedAnswers(
			{ questionnaire: v1, answers: { bottle: ["yes"], bottle_night: ["yes"] } },
			{ questionnaire: v1, answers: { bottle: ["no"] } },
		).map((change) => change.questionId);
		expect(ids).toEqual(["bottle"]);
	});
});

describe("healthAlerts", () => {
	it("starts with medicines and names what was typed", () => {
		expect(
			healthAlerts(v1, {
				conditions: ["heart", "asthma", "other_condition"],
				conditions_other: "Doença Teste",
				special_needs: ["hearing"],
				bleeding: ["yes"],
				allergies: ["rhinitis", "sting", "food"],
				allergy_food: "Amendoim",
				anesthesia: ["yes"],
				anesthesia_issue: "Desmaio",
				drug_allergy: ["yes"],
				drug_allergy_what: "Amoxicilina",
			}),
		).toEqual([
			"Alergia: Amoxicilina",
			"Alergia: Picada",
			"Alergia: Amendoim",
			"Hemorragia após ferimento ou cirurgia",
			"Anestesia: Desmaio",
			"Problemas cardíacos",
			"Asma",
			"Doença: Doença Teste",
			"Necessidade especial: Auditiva",
		]);
	});

	it("warns of a medicine allergy even without its name", () => {
		expect(healthAlerts(v1, { drug_allergy: ["yes"] })).toEqual([
			"Alergia: medicamento",
		]);
	});

	it("says nothing for “Não”, “Nenhuma”, rhinitis alone or an uneventful anesthesia", () => {
		expect(
			healthAlerts(v1, {
				drug_allergy: ["no"],
				conditions: ["none"],
				allergies: ["rhinitis"],
				anesthesia: ["yes"],
				anesthesia_issue: "Não.",
			}),
		).toEqual([]);
	});

	it("says the same thing once, and takes “Nenhum problema” for none", () => {
		expect(
			healthAlerts(v1, {
				drug_allergy: ["yes"],
				drug_allergy_what: "Látex",
				allergies: ["other_allergy"],
				allergy_other: "Látex",
				anesthesia: ["yes"],
				anesthesia_issue: "Nenhum problema",
			}),
		).toEqual(["Alergia: Látex"]);
	});

	it("says a disease typed under “Outra” once, when it is one of the options too", () => {
		expect(
			healthAlerts(v1, {
				conditions: ["asthma", "other_condition"],
				conditions_other: "Asma",
			}),
		).toEqual(["Asma"]);
		expect(healthAlerts(v1, { conditions: ["other_condition"] })).toEqual(["Outra"]);
	});

	it("keeps a contagious disease off the screen's alerts", () => {
		expect(
			healthAlerts(v1, { contagious: ["yes"], contagious_what: "Hepatite" }),
		).toEqual([]);
	});
});

describe("unansweredAlerts", () => {
	it("names what nobody answered, so that no alert is not read as good news", () => {
		expect(
			unansweredAlerts(v1, { drug_allergy: ["no"], conditions: ["none"] }),
		).toEqual(["outras alergias", "hemorragia", "anestesia", "necessidades especiais"]);
	});
});

describe("carriedAnswers", () => {
	const answers = { drug_allergy: ["yes"], drug_allergy_what: "A", soda: ["never"] };

	it("keeps everything on the same questionnaire", () => {
		const valid = cleanAnswers(v1, {
			drug_allergy: ["yes"],
			drug_allergy_what: "A",
			conditions: ["asthma"],
		});
		expect(carriedAnswers(v1, valid ?? {})).toEqual(valid);
	});

	it("drops only the question and the option a newer questionnaire left out", () => {
		const next = {
			version: 2,
			sections: v1.sections.map((section) => ({
				...section,
				questions: section.questions
					.filter(({ id }) => id !== "soda")
					.map((each) => ({
						...each,
						options: each.options.filter(({ id }) => id !== "asthma"),
					})),
			})),
		};
		expect(
			carriedAnswers(next, { ...answers, conditions: ["heart", "asthma"] }),
		).toEqual({
			conditions: ["heart"],
			drug_allergy: ["yes"],
			drug_allergy_what: "A",
		});
	});
});

describe("tooLongAnswer", () => {
	it("names the question, detail included", () => {
		expect(tooLongAnswer(v1, { drug_allergy_what: "abc" }, 2)).toBe(
			"É alérgico ou já teve reação anormal com algum remédio? A quê?",
		);
		expect(tooLongAnswer(v1, { drug_allergy_what: "abc" }, 3)).toBeNull();
	});
});
