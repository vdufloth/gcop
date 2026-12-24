import type { AnswerOption, Detail, Question, Questionnaire } from "./questionnaire.ts";

/*
 * Version 1: the clinic's paper form for children, in its order. In use since
 * the first form: never change it (see `questionnaire.ts`).
 */

const option = (id: string, label: string): AnswerOption => ({ id, label });
/** An option that rules the others out. */
const alone = (id: string, label: string): AnswerOption => ({
	id,
	label,
	exclusive: true,
});

const NONE = alone("none", "Nenhuma");
const YES_NO = [option("yes", "Sim"), option("no", "Não")];
const HOW_OFTEN = [
	...YES_NO,
	option("sometimes", "Às vezes"),
	option("often", "Frequentemente"),
];

type Extra = Pick<Question, "number" | "showIf">;

const asksText = (id: string, label: string): Question => ({
	id,
	label,
	kind: "text",
	options: [],
	details: [],
});

const asksOne = (
	id: string,
	label: string,
	options: readonly AnswerOption[],
	details: readonly Detail[] = [],
	extra: Extra = {},
): Question => ({ id, label, kind: "one", options, details, ...extra });

const asksMany = (
	id: string,
	label: string,
	options: readonly AnswerOption[],
	details: readonly Detail[] = [],
	extra: Extra = {},
): Question => ({ id, label, kind: "many", options, details, ...extra });

/** A detail asked with "Sim". */
const ifYes = (id: string, label: string, prefix?: string): Detail => ({
	id,
	label,
	when: "yes",
	prefix,
});

const WITH_BOTTLE = { showIf: { question: "bottle", option: "yes" } };

const GENERAL_HEALTH: readonly Question[] = [
	asksMany(
		"conditions",
		"Já teve ou tem alguma doença que necessite de cuidados especiais?",
		[
			option("heart", "Problemas cardíacos"),
			option("seizures", "Convulsões"),
			option("arrhythmia", "Arritmia"),
			option("diabetes", "Diabetes"),
			option("reflux", "Refluxo"),
			option("hemophilia", "Hemofilia"),
			option("sinusitis", "Sinusite"),
			option("hemorrhages", "Hemorragias"),
			option("asthma", "Asma"),
			option("bronchitis", "Bronquite"),
			option("rheumatic_fever", "Febre reumática"),
			option("anemia", "Anemia"),
			option("rickets", "Raquitismo"),
			option("anxiety", "Ansiedade"),
			option("other_condition", "Outra"),
			NONE,
		],
		[
			{
				id: "conditions_other",
				label: "Outra(s)",
				when: "other_condition",
			},
		],
		{ number: 1 },
	),
	asksOne(
		"under_care",
		"Está atualmente sob cuidados médicos?",
		YES_NO,
		[ifYes("under_care_why", "Por quê?")],
		{ number: 2 },
	),
	asksOne("psychotherapy", "Faz psicoterapia?", YES_NO, [], { number: 3 }),
	asksOne(
		"drug_allergy",
		"É alérgico ou já teve reação anormal com algum remédio?",
		YES_NO,
		[ifYes("drug_allergy_what", "A quê?")],
		{ number: 4 },
	),
	asksMany(
		"allergies",
		"Apresenta algum tipo de alergia?",
		[
			option("skin", "Pele"),
			option("sting", "Picada"),
			option("rhinitis", "Rinite"),
			option("allergic_bronchitis", "Bronquite alérgica"),
			option("animal_hair", "Pelo de animais"),
			option("food", "Alimento"),
			option("other_allergy", "Outra"),
			NONE,
		],
		[
			{
				id: "allergy_food",
				label: "Qual alimento?",
				when: "food",
				prefix: "Qual alimento",
			},
			{
				id: "allergy_other",
				label: "Outro tipo de alergia",
				when: "other_allergy",
				prefix: "Outra",
			},
		],
		{ number: 5 },
	),
	asksMany(
		"special_needs",
		"Apresenta algum tipo de necessidade especial?",
		[
			option("visual", "Visual"),
			option("motor", "Motora"),
			option("hearing", "Auditiva"),
			option("speech", "Na fala"),
			option("mental", "Mental"),
			option("down_syndrome", "Síndrome de Down"),
			option("other_need", "Outra"),
			NONE,
		],
		[{ id: "special_needs_other", label: "Qual?", when: "other_need" }],
		{ number: 6 },
	),
	asksOne(
		"bleeding",
		"Já apresentou hemorragia após ferimento ou cirurgia?",
		YES_NO,
		[],
		{ number: 7 },
	),
	asksOne(
		"hospitalized",
		"Já esteve hospitalizado?",
		YES_NO,
		[
			ifYes("hospital_when", "Quando?", "Quando"),
			ifYes("hospital_why", "Por quê?", "Por quê"),
		],
		{ number: 8 },
	),
	asksOne("surgery", "Já fez alguma cirurgia?", YES_NO, [
		ifYes("surgery_what", "Qual, quando e por quê?"),
	]),
	asksOne(
		"contagious",
		"Tem doença contagiosa (aids, sífilis, hepatite)?",
		YES_NO,
		[ifYes("contagious_what", "Qual?")],
		{ number: 9 },
	),
	asksMany(
		"childhood",
		"Doenças da infância que já teve",
		[
			option("measles", "Sarampo"),
			option("whooping_cough", "Coqueluche"),
			option("chickenpox", "Varicela"),
			option("mumps", "Caxumba"),
			option("rubella", "Rubéola"),
			NONE,
		],
		[],
		{ number: 10 },
	),
	asksText("pediatrician", "Nome do médico pediatra"),
];

const ORAL_HEALTH: readonly Question[] = [
	asksOne("toothache", "Teve dor nos dentes?", YES_NO),
	asksOne("anesthesia", "Já recebeu anestesia dental?", YES_NO, [
		ifYes("anesthesia_issue", "Houve algum problema? (em branco se não houve)"),
	]),
	asksOne(
		"trauma",
		"Já teve queda, acidente ou batida na face, boca ou dentes?",
		YES_NO,
		[ifYes("trauma_age", "Quando aconteceu? (idade)")],
	),
	asksOne("habits", "Chupa bico, dedo ou lábios, ou rói unhas?", YES_NO, [
		ifYes("habits_which", "Qual hábito?"),
	]),
	asksOne("grinding", "Range os dentes durante a noite?", YES_NO),
	asksOne("brushes_alone", "Higiene oral: a criança escova sozinha?", YES_NO),
	asksOne(
		"parents_help",
		"Mãe ou pai ajudam a escovar ao menos uma vez ao dia?",
		YES_NO,
	),
	asksOne("floss", "Usa fio dental?", YES_NO),
	asksOne("toothpaste", "Usa creme dental?", [
		option("with_fluoride", "Com flúor"),
		option("without_fluoride", "Sem flúor"),
		option("no", "Não usa"),
	]),
];

const EATING_HABITS: readonly Question[] = [
	asksOne("breastfed", "Foi amamentada no seio?", YES_NO, [
		ifYes("breastfed_until", "Até quando?"),
	]),
	asksOne("bottle", "Toma mamadeira?", YES_NO),
	asksMany(
		"bottle_sweet",
		"A mamadeira é adoçada?",
		[
			alone("no", "Não"),
			option("sugar", "Açúcar"),
			option("chocolate_powder", "Nescau"),
		],
		[],
		WITH_BOTTLE,
	),
	asksOne("bottle_night", "Toma mamadeira durante a noite?", YES_NO, [], WITH_BOTTLE),
	asksOne("bottle_sleep", "Dorme tomando mamadeira?", YES_NO, [], WITH_BOTTLE),
	asksOne("eats_well", "Come bem nas refeições principais?", YES_NO),
	asksOne("snacking", "Come a toda hora (“beliscar”)?", YES_NO),
	asksOne("sweets", "Come doces em geral", [
		option("many_times", "Diversas vezes ao dia"),
		option("dessert", "Somente de sobremesa"),
	]),
	asksOne("soda", "Toma refrigerante", [
		option("meals", "Somente durante as refeições"),
		option("any_time", "A qualquer hora"),
		option("weekends", "Somente em finais de semana"),
	]),
	asksOne("juice", "Suco ou chá adoçado", [
		option("any_time", "A qualquer hora"),
		option("meals", "Durante refeições"),
	]),
];

export const QUESTIONNAIRE_V1: Questionnaire = {
	version: 1,
	sections: [
		{
			id: "visit",
			title: "Consulta",
			questions: [
				asksText("referral", "Quem recomendou nosso consultório?"),
				asksText("reason", "Motivo da consulta"),
				asksOne("seen_dentist", "A criança já foi ao dentista?", YES_NO, [
					ifYes("last_checkup", "Data da última revisão", "Última revisão"),
				]),
			],
		},
		{ id: "general_health", title: "Saúde geral", questions: GENERAL_HEALTH },
		{
			id: "birth",
			title: "Pré e pós-natal",
			questions: [
				asksOne(
					"pregnancy",
					"A gestação foi",
					[option("normal", "Normal"), option("problem", "Houve problema")],
					[{ id: "pregnancy_what", label: "Qual?", when: "problem" }],
				),
				asksOne("birth", "O parto foi", [
					option("normal", "Normal"),
					option("cesarean", "Cesariana"),
				]),
				asksOne(
					"newborn",
					"Logo após o nascimento ou nos primeiros meses, teve algum problema de saúde?",
					YES_NO,
					[ifYes("newborn_what", "Qual?")],
				),
			],
		},
		{
			id: "breathing",
			title: "Padrão respiratório",
			questions: [
				asksOne("mouth_open", "Dorme com a boca aberta", HOW_OFTEN),
				asksOne("snores", "Ronca durante a noite", HOW_OFTEN),
				asksOne("drools", "Baba no travesseiro", HOW_OFTEN),
				asksOne(
					"mouth_day",
					"Durante atividades como brincar, ler ou ver televisão, mantém a boca",
					[
						option("open", "Aberta"),
						option("closed", "Fechada"),
						option("not_noticed", "Não observei"),
					],
				),
				asksOne(
					"adenoids",
					"Já teve diagnóstico de adenoide, amígdalas hipertrofiadas ou desvio de septo?",
					YES_NO,
					[ifYes("adenoids_what", "Qual?")],
				),
			],
		},
		{ id: "oral_health", title: "Saúde bucal", questions: ORAL_HEALTH },
		{ id: "eating", title: "Hábitos alimentares", questions: EATING_HABITS },
		{
			id: "psychosocial",
			title: "Aspectos psicossociais",
			questions: [
				asksOne("temperament", "Tipo psicológico", [
					option("introvert", "Introvertido"),
					option("extrovert", "Extrovertido"),
				]),
				asksMany("sociability", "Sociabilidade", [
					option("normal", "Normal"),
					option("tantrums", "Birra"),
					option("aggressive", "Agressividade"),
					option("isolation", "Isolamento"),
				]),
				asksOne("fears", "Apresenta medo, ansiedade ou fobia?", YES_NO, [
					ifYes("fears_what", "Qual?"),
				]),
				asksText("fun", "Diversões que aprecia"),
				asksText("siblings", "Quantos irmãos?"),
				asksOne("separated", "Os pais são separados?", YES_NO),
				asksOne("school", "Vai à escola?", YES_NO, [
					ifYes("school_name", "Qual escola?"),
					ifYes("school_grade", "Série", "Série"),
					ifYes("school_shift", "Turno", "Turno"),
				]),
			],
		},
	],
};
