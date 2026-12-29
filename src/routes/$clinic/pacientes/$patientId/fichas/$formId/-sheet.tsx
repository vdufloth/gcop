import { getRouteApi } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { ClinicLogo } from "../../../../../../components/clinic-logo.tsx";
import { formatCpf } from "../../../../../../core/domain/cpf.ts";
import { formatDate } from "../../../../../../core/domain/dates.ts";
import {
	GUARDIAN_LABELS,
	type GuardianDetails,
} from "../../../../../../core/domain/guardian.ts";
import {
	describeAnswer,
	isAsked,
	NOT_ANSWERED,
} from "../../../../../../core/domain/health-form/answers.ts";
import { questionnaireOf } from "../../../../../../core/domain/health-form/questionnaire.ts";
import { ageText } from "../../../../../../core/domain/patient.ts";
import { formatPhone } from "../../../../../../core/domain/phone.ts";
import { formatZipCode } from "../../../../../../core/domain/zip-code.ts";
import type { HealthFormDetail } from "../../../../../../core/use-cases/health-forms.ts";
import { respondentText } from "../../-health-form-labels.ts";
import { SEX_LABELS } from "../../-registration-draft.ts";

const clinicRoute = getRouteApi("/$clinic");

/** An answer longer than this takes the whole width. */
const WIDE_ANSWER = 70;

/**
 * A completed form as it is read and printed (`.health-form`, see
 * `-print-style.tsx`): the registration of the day it was completed, every
 * question with its answer and, on paper only, the clinic's letterhead and the
 * guardian's signature.
 *
 * Example: `<HealthFormSheet form={form} />`.
 */
export function HealthFormSheet({ form }: { form: HealthFormDetail }) {
	const { sections } = questionnaireOf(form.questionnaireVersion);
	return (
		<article className="health-form flex flex-col gap-6 print:block print:[&>*+*]:mt-4">
			<Letterhead form={form} />
			{form.alerts.length > 0 || form.unansweredAlerts.length > 0 ? (
				<p className="form-alerts rounded-lg border border-destructive px-4 py-2 wrap-anywhere">
					<strong className="mr-2 text-destructive">Alertas</strong>
					<strong className="font-semibold">
						{form.alerts.join(" · ") || "Nenhum nas respostas dadas"}
					</strong>
					{form.unansweredAlerts.length > 0
						? ` · Não respondido: ${form.unansweredAlerts.join(", ")}`
						: null}
				</p>
			) : null}
			<PatientBlock form={form} />
			{form.identity.guardians.map((guardian, index) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: a read-only list in a fixed order
				<GuardianBlock key={index} guardian={guardian} />
			))}
			<RespondentBlock form={form} />
			{sections.map((section) => (
				<Block key={section.id} title={section.title}>
					{section.questions
						.filter((question) => isAsked(question, form.answers))
						.map((question) => {
							const { main, details } = describeAnswer(question, form.answers);
							const more = details.join(". ");
							const wide = (main?.length ?? 0) + more.length > WIDE_ANSWER;
							return (
								<Item key={question.id} label={question.label} wide={wide}>
									{main === null ? null : (
										<>
											<strong className="font-semibold">{main}</strong>
											{more ? ` · ${more}` : null}
										</>
									)}
								</Item>
							);
						})}
				</Block>
			))}
			<Signature form={form} />
		</article>
	);
}

/** On paper the form opens with the clinic; on screen the app's header has it. */
function Letterhead({ form }: { form: HealthFormDetail }) {
	const { shell } = clinicRoute.useRouteContext();
	const { name, logoUrl } = shell.clinic;
	return (
		<div className="form-letterhead hidden items-center justify-between gap-6 pb-3 print:flex">
			<div className="flex min-w-0 items-center gap-3">
				<ClinicLogo src={logoUrl} name="" className="max-h-[18mm] max-w-[50mm]" />
				<p className="font-heading text-lg font-semibold wrap-anywhere">{name}</p>
			</div>
			<div className="shrink-0 text-right">
				<h2 className="text-lg font-semibold">Ficha de saúde</h2>
				<p>{formatDate(form.date)}</p>
			</div>
		</div>
	);
}

/** `whole`: never split between two printed pages. */
function Block({
	title,
	whole = false,
	children,
}: {
	title: string;
	whole?: boolean;
	children: ReactNode;
}) {
	return (
		<section className={whole ? "break-inside-avoid" : undefined}>
			<h2 className="border-b pb-1 font-semibold">{title}</h2>
			<dl className="mt-2 grid gap-x-6 gap-y-3 sm:grid-cols-2 print:grid-cols-3 print:gap-y-2">
				{children}
			</dl>
		</section>
	);
}

/** One question and its answer; without one it says so, never blank. */
function Item({
	label,
	wide = false,
	children,
}: {
	label: string;
	wide?: boolean;
	children: ReactNode;
}) {
	return (
		<div className={`min-w-0 ${wide ? "sm:col-span-2 print:col-span-3" : ""}`}>
			<dt className="text-sm text-muted-foreground print:text-[8pt]">{label}</dt>
			<dd className="whitespace-pre-line wrap-anywhere">
				{children ?? <span className="text-muted-foreground">{NOT_ANSWERED}</span>}
			</dd>
		</div>
	);
}

/** A field of the registration; one never filled in is a dash. */
function Field({ label, value }: { label: string; value: string | null }) {
	return (
		<Item label={label}>
			<strong className="font-semibold">{value || "—"}</strong>
		</Item>
	);
}

function joined(...parts: (string | null)[]): string {
	return parts.filter(Boolean).join(", ");
}

function PatientBlock({ form }: { form: HealthFormDetail }) {
	const { identity } = form;
	const age = ageText(identity.birthDate, form.date);
	const birth = identity.birthDate ? formatDate(identity.birthDate) : null;
	return (
		<Block whole title="Paciente">
			<Field label="Nome" value={identity.name} />
			<Field label="Nascimento" value={birth && age ? `${birth} (${age})` : birth} />
			<Field label="Sexo" value={identity.sex && SEX_LABELS[identity.sex]} />
			<Field label="CPF" value={identity.cpf && formatCpf(identity.cpf)} />
			<Field
				label="Endereço"
				value={joined(identity.address, identity.addressNumber, identity.district)}
			/>
			<Field
				label="Cidade e CEP"
				value={joined(
					identity.city,
					identity.zipCode && formatZipCode(identity.zipCode),
				)}
			/>
		</Block>
	);
}

function GuardianBlock({ guardian }: { guardian: GuardianDetails }) {
	const label = GUARDIAN_LABELS[guardian.relationship];
	return (
		<Block whole title={guardian.isContact ? `${label} (contato)` : label}>
			<Field label="Nome" value={guardian.name} />
			<Field label="CPF" value={guardian.cpf && formatCpf(guardian.cpf)} />
			<Field label="Celular" value={guardian.phone && formatPhone(guardian.phone)} />
			<Field label="Profissão" value={guardian.profession} />
			<Field label="Local de trabalho" value={guardian.workplace} />
			<Field label="E-mail" value={guardian.email} />
		</Block>
	);
}

/** Screen only: on paper who answered is beside the signature. */
function RespondentBlock({ form }: { form: HealthFormDetail }) {
	const { name, relationship, rg, cpf } = form.respondent;
	return (
		<div className="print:hidden">
			<Block title="Respondida por">
				<Field label="Nome" value={name} />
				<Field
					label="Parentesco"
					value={relationship && GUARDIAN_LABELS[relationship]}
				/>
				<Field label="RG" value={rg} />
				<Field label="CPF" value={cpf && formatCpf(cpf)} />
			</Block>
		</div>
	);
}

/** Paper only: the signature is made on it. */
function Signature({ form }: { form: HealthFormDetail }) {
	const { rg, cpf } = form.respondent;
	const documents = [rg ? `RG ${rg}` : null, cpf ? `CPF ${formatCpf(cpf)}` : null];
	const signer = [respondentText(form.respondent), ...documents.filter(Boolean)];
	return (
		<div className="form-signature hidden rounded-lg border p-4 print:block">
			<p>
				Ficha respondida por <strong>{signer.join(", ")}</strong>, que assume a
				responsabilidade pelos dados fornecidos.
			</p>
			<div className="mt-[14mm] grid grid-cols-[2fr_1fr] gap-8">
				<p className="border-t border-foreground pt-1">Assinatura do responsável</p>
				<p className="border-t border-foreground pt-1">Data</p>
			</div>
		</div>
	);
}
