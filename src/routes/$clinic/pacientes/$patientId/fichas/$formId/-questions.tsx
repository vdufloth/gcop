import { LimitedTextarea } from "../../../../../../components/limited-field.tsx";
import { MoreText } from "../../../../../../components/more-text.tsx";
import { Label } from "../../../../../../components/ui/label.tsx";
import {
	type AnswerChange,
	type Answers,
	isAsked,
	markedOptions,
	textOf,
	toggledOptions,
} from "../../../../../../core/domain/health-form/answers.ts";
import type {
	Question,
	QuestionSection,
} from "../../../../../../core/domain/health-form/questionnaire.ts";
import { TEXT_LIMITS } from "../../../../../../core/domain/text.ts";

type OnAnswer = (id: string, answer: string | string[]) => void;

/**
 * The questions of a section: options as buttons, free texts, and each "Qual?"
 * only while the option that asks for it is marked. What differs from the form
 * before says what it was.
 */
export function SectionQuestions({
	section,
	answers,
	changes,
	onAnswer,
}: {
	section: QuestionSection;
	answers: Answers;
	changes: readonly AnswerChange[];
	onAnswer: OnAnswer;
}) {
	return (
		<div className="flex flex-col divide-y">
			{section.questions
				.filter((question) => isAsked(question, answers))
				.map((question) => (
					<QuestionField
						key={question.id}
						question={question}
						answers={answers}
						change={changes.find((change) => change.questionId === question.id)}
						onAnswer={onAnswer}
					/>
				))}
		</div>
	);
}

function QuestionField({
	question,
	answers,
	change,
	onAnswer,
}: {
	question: Question;
	answers: Answers;
	change: AnswerChange | undefined;
	onAnswer: OnAnswer;
}) {
	const changed = change ? (
		<ChangedNote from={change.from} label={question.label} />
	) : null;
	if (question.kind === "text") {
		return (
			<div className="flex flex-col gap-2 py-5">
				<div className="flex flex-wrap items-center gap-2">
					<Label htmlFor={question.id} className="text-base">
						{question.label}
					</Label>
					{changed}
				</div>
				<AnswerText id={question.id} answers={answers} onAnswer={onAnswer} />
			</div>
		);
	}
	const marked = markedOptions(answers, question.id);
	const title = question.number
		? `${question.number}. ${question.label}`
		: question.label;
	return (
		<fieldset className="flex min-w-0 flex-col gap-3 py-5">
			<legend className="contents">
				<span className="font-medium">{title}</span>
			</legend>
			{changed ? <div>{changed}</div> : null}
			<div className="flex flex-wrap gap-2">
				{question.options.map((option) => (
					<button
						key={option.id}
						type="button"
						aria-pressed={marked.includes(option.id)}
						onClick={() =>
							onAnswer(question.id, toggledOptions(question, marked, option.id))
						}
						className="min-h-11 rounded-full border border-input bg-background px-4 text-sm font-medium outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
					>
						{option.label}
					</button>
				))}
			</div>
			{question.details
				.filter((detail) => marked.includes(detail.when))
				.map((detail) => (
					<div key={detail.id} className="flex flex-col gap-2 sm:ml-4">
						<Label htmlFor={detail.id}>{detail.label}</Label>
						<AnswerText id={detail.id} answers={answers} onAnswer={onAnswer} />
					</div>
				))}
		</fieldset>
	);
}

function AnswerText({
	id,
	answers,
	onAnswer,
}: {
	id: string;
	answers: Answers;
	onAnswer: OnAnswer;
}) {
	return (
		<LimitedTextarea
			id={id}
			rows={1}
			className="min-h-11"
			defaultValue={textOf(answers, id)}
			limit={TEXT_LIMITS.answer}
			autoComplete="off"
			onChange={(event) => onAnswer(id, event.target.value)}
		/>
	);
}

/** What the answer was on the form before. */
function ChangedNote({ from, label }: { from: string; label: string }) {
	return (
		<div className="w-fit max-w-full rounded-md bg-status-partial px-2 py-0.5 text-xs font-medium text-status-partial-foreground">
			<MoreText lines={3} about={`resposta de antes, ${label}`}>
				{`Mudou · antes: ${from}`}
			</MoreText>
		</div>
	);
}
