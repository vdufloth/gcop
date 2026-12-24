import { useNavigate, useRouter } from "@tanstack/react-router";
import { Check, CloudAlert, LoaderCircle } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { FormField } from "../../../../../../components/form-field.tsx";
import { OptionSelect } from "../../../../../../components/option-select.tsx";
import { Button } from "../../../../../../components/ui/button.tsx";
import { useClinicOptions } from "../../../../../../components/use-clinic.ts";
import type { IsoDate } from "../../../../../../core/domain/dates.ts";
import {
	type AnswerChange,
	type Answers,
	changedAnswers,
	cleanAnswers,
	unanswered,
} from "../../../../../../core/domain/health-form/answers.ts";
import {
	type Questionnaire,
	questionnaireOf,
	questionsOf,
} from "../../../../../../core/domain/health-form/questionnaire.ts";
import type { HealthFormDetail } from "../../../../../../core/use-cases/health-forms.ts";
import { focusFirstInvalid } from "../../../../../../lib/focus-invalid.ts";
import { finishHealthForm } from "../../../../../../server/health-forms.functions.ts";
import { writtenCpf } from "../../-registration-draft.ts";
import { Conclusion, isFormDate, type RespondentFields } from "./-conclusion.tsx";
import type { DraftFields, SaveState } from "./-draft-saver.ts";
import { SectionQuestions } from "./-questions.tsx";
import { useDraftSaver } from "./-use-draft-saver.ts";

const SECTION_TITLE_ID = "form-section-title";

/** After a render that may have replaced the whole editor. */
function focusSectionTitle() {
	requestAnimationFrame(() => {
		document.getElementById(SECTION_TITLE_ID)?.focus({ preventScroll: true });
	});
}

/** The step after the last section. */
const CONCLUSION = { id: "conclusion", title: "Responsável e conclusão" };

function changesSince(
	previous: HealthFormDetail["previous"],
	questionnaire: Questionnaire,
	answers: Answers,
): AnswerChange[] {
	if (!previous) return [];
	return changedAnswers(
		{
			questionnaire: questionnaireOf(previous.questionnaireVersion),
			answers: previous.answers,
		},
		{ questionnaire, answers: cleanAnswers(questionnaire, answers) ?? answers },
	);
}

/**
 * What of the fields can be sent: a date or CPF still being typed would refuse
 * the whole save, so the last good one goes in its place. Completing the form
 * asks for them to be right.
 */
function sendable(fields: DraftFields, lastSent: DraftFields, today: IsoDate) {
	const cpf = fields.respondent.cpf?.trim() ?? "";
	return {
		...fields,
		date: isFormDate(fields.date, today) ? fields.date : lastSent.date,
		respondent: {
			...fields.respondent,
			cpf: cpf === "" ? "" : (writtenCpf(cpf) ?? lastSent.respondent.cpf),
		},
	};
}

/**
 * Fills in a draft, one section at a time in the order of the paper, saving by
 * itself. Going on marks the section as gone through; the last step says who
 * answered and completes the form.
 */
export function HealthFormEditor({
	clinic,
	form,
}: {
	clinic: string;
	form: HealthFormDetail;
}) {
	const router = useRouter();
	const { today } = useClinicOptions();
	const questionnaire = questionnaireOf(form.questionnaireVersion);
	const steps = [...questionnaire.sections, CONCLUSION];
	const [fields, setFields] = useState<DraftFields>({
		date: form.date,
		answers: form.answers,
		reviewedSections: form.reviewedSections,
		respondent: form.respondent,
	});
	const [stepId, setStepId] = useState(
		() =>
			steps.find((step) => !form.reviewedSections.includes(step.id))?.id ??
			CONCLUSION.id,
	);
	const { state, saver } = useDraftSaver(clinic, form);
	const lastSent = useRef(fields);
	const heading = useRef<HTMLHeadingElement>(null);
	const changes = useMemo(
		() => changesSince(form.previous, questionnaire, fields.answers),
		[form.previous, questionnaire, fields.answers],
	);
	// A toast of the page before would sit over the buttons on a phone.
	useEffect(() => void toast.dismiss(), []);
	const position = steps.findIndex((step) => step.id === stepId);
	const section = questionnaire.sections.find((each) => each.id === stepId);

	function update(changed: Partial<DraftFields>) {
		const next = { ...fields, ...changed };
		setFields(next);
		lastSent.current = sendable(next, lastSent.current, today);
		saver.change(lastSent.current);
	}

	/** The button pressed goes away with the warning: the focus must not. */
	async function retry() {
		focusSectionTitle();
		await saver.flush();
	}

	async function reload() {
		const loses =
			"O que foi digitado aqui e ainda não foi salvo será perdido. Recarregar?";
		if (saver.isUnsaved() && !window.confirm(loses)) return;
		saver.abandon();
		await router.invalidate();
		focusSectionTitle();
	}

	function goTo(id: string) {
		setStepId(id);
		requestAnimationFrame(() => {
			heading.current?.focus({ preventScroll: true });
			heading.current?.scrollIntoView({ block: "start" });
		});
	}

	function goOn() {
		const next = steps[position + 1];
		if (!section || !next) return;
		if (!fields.reviewedSections.includes(section.id)) {
			update({ reviewedSections: [...fields.reviewedSections, section.id] });
		}
		goTo(next.id);
	}

	const goBack = () => goTo(steps[position - 1]?.id ?? stepId);

	return (
		<>
			<div className="mb-4 flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg bg-muted px-4 py-2 text-sm">
				<span>
					<strong className="font-semibold">
						{fields.reviewedSections.length} de {questionnaire.sections.length}
					</strong>{" "}
					seções conferidas
				</span>
				<SaveStatus
					state={state}
					leftOut={leftOut(fields, today)}
					onRetry={retry}
					onReload={reload}
				/>
			</div>
			<div className="lg:grid lg:grid-cols-[14.5rem_minmax(0,1fr)] lg:gap-7">
				<StepList
					steps={steps}
					current={stepId}
					reviewed={fields.reviewedSections}
					onStep={goTo}
				/>
				{/* Room to scroll the buttons out from under the save warning. */}
				<div className="min-w-0 pb-32">
					<h2
						ref={heading}
						id={SECTION_TITLE_ID}
						tabIndex={-1}
						className="scroll-mt-4 border-b pb-3 text-lg font-semibold outline-none"
					>
						{steps[position]?.title}
					</h2>
					{section ? (
						<>
							<SectionQuestions
								key={section.id}
								section={section}
								answers={fields.answers}
								changes={changes}
								onAnswer={(id, answer) =>
									update({ answers: { ...fields.answers, [id]: answer } })
								}
							/>
							<div className="flex justify-between gap-2 border-t pt-4">
								<Button variant="outline" onClick={goBack} disabled={position === 0}>
									Voltar
								</Button>
								<Button onClick={goOn}>Conferida, próxima seção</Button>
							</div>
						</>
					) : (
						<ConclusionStep
							clinic={clinic}
							form={form}
							today={today}
							fields={fields}
							questionnaire={questionnaire}
							onChange={update}
							onBack={goBack}
							flush={saver.flush}
						/>
					)}
				</div>
			</div>
		</>
	);
}

/** Where the steps are listed: a list on wide screens, a select on a phone. */
function StepList({
	steps,
	current,
	reviewed,
	onStep,
}: {
	steps: { id: string; title: string }[];
	current: string;
	reviewed: string[];
	onStep: (id: string) => void;
}) {
	return (
		<>
			<div className="mb-4 lg:hidden">
				<FormField label="Seção" htmlFor="form-step">
					<OptionSelect
						id="form-step"
						value={current}
						onChange={(event) => onStep(event.target.value)}
						options={steps.map((step) => ({
							value: step.id,
							label: reviewed.includes(step.id) ? `${step.title} ✓` : step.title,
						}))}
					/>
				</FormField>
			</div>
			<nav aria-label="Seções da ficha" className="hidden lg:block">
				<ol className="flex flex-col gap-1">
					{steps.map((step, index) => (
						<li key={step.id}>
							<button
								type="button"
								aria-current={step.id === current ? "step" : undefined}
								onClick={() => onStep(step.id)}
								className="flex min-h-10 w-full items-center gap-3 rounded-md px-3 text-left text-sm font-medium outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-[current=step]:bg-secondary aria-[current=step]:text-secondary-foreground"
							>
								{reviewed.includes(step.id) ? (
									<span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-status-paid text-status-paid-foreground">
										<Check aria-hidden="true" className="size-3.5" />
										<span className="sr-only">Conferida:</span>
									</span>
								) : (
									<span
										aria-hidden="true"
										className="flex size-6 shrink-0 items-center justify-center rounded-full border bg-background text-xs"
									>
										{index + 1}
									</span>
								)}
								{step.title}
							</button>
						</li>
					))}
				</ol>
			</nav>
		</>
	);
}

/**
 * One line in the bar, always the same height. A failure also shows a warning
 * fixed on the screen: it is seen from any point of a long section, and the
 * page never moves under a finger that is pressing something.
 */
function SaveStatus({
	state,
	leftOut,
	onRetry,
	onReload,
}: {
	state: SaveState;
	/** Half typed fields that were not sent ("CPF"), or "". */
	leftOut: string;
	onRetry: () => void;
	onReload: () => void;
}) {
	if (state.status === "failed") {
		return (
			<>
				<span className="flex items-center gap-2 font-medium text-destructive">
					<CloudAlert aria-hidden="true" className="size-4 shrink-0" />
					Não salvo
				</span>
				<div
					role="alert"
					className="fixed right-4 bottom-(--toast-bottom) left-4 z-30 flex items-center justify-between gap-3 rounded-lg border border-destructive bg-background px-4 py-3 text-destructive shadow-lg lg:left-auto lg:max-w-md"
				>
					<span className="min-w-0 wrap-anywhere">{state.message}</span>
					<Button
						type="button"
						size="sm"
						variant="outline"
						onClick={state.stale ? onReload : onRetry}
					>
						{state.stale ? "Recarregar" : "Tentar de novo"}
					</Button>
				</div>
			</>
		);
	}
	const isSaving = state.status === "saving";
	const Icon = isSaving ? LoaderCircle : Check;
	return (
		<span
			className={`flex items-center gap-2 font-medium ${isSaving ? "text-muted-foreground" : "text-status-paid-foreground"}`}
		>
			<Icon aria-hidden="true" className="size-4" />
			{isSaving ? "Salvando…" : leftOut ? `Salvo, menos ${leftOut}` : "Rascunho salvo"}
		</span>
	);
}

function ConclusionStep({
	clinic,
	form,
	today,
	fields,
	questionnaire,
	onChange,
	onBack,
	flush,
}: {
	clinic: string;
	form: HealthFormDetail;
	today: string;
	fields: DraftFields;
	questionnaire: Questionnaire;
	onChange: (changes: Partial<DraftFields>) => void;
	onBack: () => void;
	flush: () => Promise<number | null>;
}) {
	const navigate = useNavigate();
	const router = useRouter();
	const [pending, setPending] = useState(false);
	const [problem, setProblem] = useState<string | null>(null);
	const [marksMissing, setMarksMissing] = useState(false);
	const step = useRef<HTMLFieldSetElement>(null);
	const message = useRef<HTMLParagraphElement>(null);
	const toReview = questionnaire.sections.filter(
		({ id }) => !fields.reviewedSections.includes(id),
	);

	async function complete(): Promise<string | null> {
		if (!isFormDate(fields.date, today)) return "Informe a data da ficha, até hoje.";
		const missing = missingRespondent(fields.respondent);
		setMarksMissing(missing !== null);
		if (missing) return missing;
		const version = await flush();
		if (version === null) return "O rascunho não foi salvo. Veja o aviso.";
		const input = { id: form.id, version };
		const result = await finishHealthForm({ data: { clinicSlug: clinic, input } });
		// Completed already (in another tab, or the answer was lost): shows it.
		if (!result.ok && result.code === "locked") {
			await router.invalidate();
			return null;
		}
		if (!result.ok) return result.message;
		await navigate({
			to: "/$clinic/pacientes/$patientId/fichas/$formId",
			params: { clinic, patientId: form.patientId, formId: form.id },
		});
		toast.success("Ficha concluída. Imprima para assinar e arquivar.");
		return null;
	}

	/** To the field that is wrong or, with none marked, to the message. */
	function showRefusal() {
		requestAnimationFrame(() => {
			if (step.current?.querySelector('[aria-invalid="true"]')) {
				return focusFirstInvalid(step.current);
			}
			message.current?.focus({ preventScroll: true });
			message.current?.scrollIntoView({ block: "center" });
		});
	}

	async function onComplete() {
		setPending(true);
		setProblem(null);
		try {
			const refusal = await complete();
			setProblem(refusal);
			if (refusal) showRefusal();
		} catch {
			setProblem("Não foi possível concluir. Tente de novo.");
		} finally {
			setPending(false);
		}
	}

	return (
		<fieldset ref={step} disabled={pending} className="min-w-0">
			<Conclusion
				date={fields.date}
				today={today}
				respondent={fields.respondent}
				toReview={toReview.map((section) => section.title)}
				unansweredCount={unanswered(questionsOf(questionnaire), fields.answers).length}
				marksMissing={marksMissing}
				onDate={(date) => onChange({ date })}
				onRespondent={(changes) =>
					onChange({ respondent: { ...fields.respondent, ...changes } })
				}
			/>
			{problem ? (
				<p
					ref={message}
					role="alert"
					tabIndex={-1}
					className="mb-4 text-sm wrap-anywhere text-destructive outline-none"
				>
					{problem}
				</p>
			) : null}
			<div className="flex justify-between gap-2 border-t pt-4">
				<Button variant="outline" onClick={onBack}>
					Voltar
				</Button>
				<Button onClick={onComplete} disabled={pending}>
					{pending ? "Concluindo…" : "Concluir ficha"}
				</Button>
			</div>
		</fieldset>
	);
}

/** What on the last step is half typed, and so was not sent with the rest. */
function leftOut({ date, respondent }: DraftFields, today: IsoDate): string {
	const cpf = respondent.cpf?.trim();
	return [
		cpf && writtenCpf(cpf) === null ? "CPF" : null,
		isFormDate(date, today) ? null : "data",
	]
		.filter(Boolean)
		.join(" e ");
}

/** What stops the form from being completed about who answered it, if anything. */
function missingRespondent({
	name,
	relationship,
	cpf,
}: RespondentFields): string | null {
	if (!name?.trim() || !relationship) return "Informe quem respondeu e o parentesco.";
	if (cpf?.trim() && writtenCpf(cpf) === null) return "CPF de quem respondeu inválido.";
	return null;
}
