import type { ReactNode } from "react";
import { formatCpf } from "../../../../core/domain/cpf.ts";
import { formatDate, type IsoDate } from "../../../../core/domain/dates.ts";
import {
	GUARDIAN_LABELS,
	type GuardianDetails,
} from "../../../../core/domain/guardian.ts";
import { ageText } from "../../../../core/domain/patient.ts";
import { formatPhone } from "../../../../core/domain/phone.ts";
import { formatZipCode } from "../../../../core/domain/zip-code.ts";
import type { PatientDetail } from "../../../../core/use-cases/patients.ts";
import { SEX_LABELS } from "./-registration-draft.ts";

function bornOn(birthDate: IsoDate | null, today: IsoDate): string | null {
	if (birthDate === null) return null;
	const age = ageText(birthDate, today);
	return age ? `${formatDate(birthDate)} (${age})` : formatDate(birthDate);
}

/** "Rua Exemplo, 100, Bairro Teste, Cidade Teste, CEP 01310-100", with what there is. */
function addressOf(patient: PatientDetail): ReactNode {
	const { address, addressNumber, district, city, zipCode } = patient;
	const place = [address, addressNumber, district, city].filter(Boolean).join(", ");
	if (!zipCode) return place || null;
	return (
		<>
			{place ? `${place}, ` : null}
			<span className="whitespace-nowrap">CEP {formatZipCode(zipCode)}</span>
		</>
	);
}

/**
 * The registration on the patient's page. Birth date, guardian and notes always
 * show, empty or not; the fields only the full registration asks for show once
 * filled in, so a patient registered in a hurry is not a page of dashes.
 */
export function PatientRegistrationView({
	patient,
	today,
}: {
	patient: PatientDetail;
	today: IsoDate;
}) {
	const { guardians } = patient;
	const address = addressOf(patient);
	return (
		<dl className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2">
			<Item label="Data de nascimento">{bornOn(patient.birthDate, today)}</Item>
			{patient.sex ? <Item label="Sexo">{SEX_LABELS[patient.sex]}</Item> : null}
			{patient.cpf ? <Item label="CPF">{formatCpf(patient.cpf)}</Item> : null}
			{address ? <Item label="Endereço">{address}</Item> : null}
			{guardians.length === 0 ? <Item label="Responsável">{null}</Item> : null}
			{guardians.map((guardian, index) => (
				<Item
					// biome-ignore lint/suspicious/noArrayIndexKey: a read-only list in a fixed order
					key={index}
					label={guardianTitle(guardian, guardians.length > 1)}
				>
					<GuardianSummary guardian={guardian} />
				</Item>
			))}
			<Item label="Observações">{patient.notes}</Item>
		</dl>
	);
}

function guardianTitle(guardian: GuardianDetails, severalGuardians: boolean): string {
	const label = GUARDIAN_LABELS[guardian.relationship];
	return severalGuardians && guardian.isContact ? `${label} (contato)` : label;
}

function GuardianSummary({ guardian }: { guardian: GuardianDetails }) {
	const { name, phone, email, cpf, profession, workplace } = guardian;
	const main = [name ?? "Sem nome", phone ? formatPhone(phone) : null].filter(Boolean);
	const more = [
		email,
		cpf ? `CPF ${formatCpf(cpf)}` : null,
		profession,
		workplace,
	].filter(Boolean);
	return (
		<>
			{main.map((text) => (
				<span key={text} className="block">
					{text}
				</span>
			))}
			{more.length > 0 ? (
				<span className="block text-sm text-muted-foreground">{more.join(" · ")}</span>
			) : null}
		</>
	);
}

function Item({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div className="min-w-0">
			<dt className="text-sm text-muted-foreground">{label}</dt>
			<dd className="mt-0.5 whitespace-pre-wrap break-words">{children ?? "—"}</dd>
		</div>
	);
}
