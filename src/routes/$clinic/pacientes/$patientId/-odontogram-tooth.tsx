import { getRouteApi } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { type Choice, ChoiceChips } from "../../../../components/choice-chips.tsx";
import { FieldErrorsProvider, FormField } from "../../../../components/form-field.tsx";
import { FormInput } from "../../../../components/form-input.tsx";
import { MARK_COLORS } from "../../../../components/odontogram/marks.ts";
import { ToothViews } from "../../../../components/odontogram/tooth-views.tsx";
import { Button } from "../../../../components/ui/button.tsx";
import { useClinicOptions } from "../../../../components/use-clinic.ts";
import { useRefusal } from "../../../../components/use-refusal.ts";
import { formatDate, type IsoDate } from "../../../../core/domain/dates.ts";
import { newId } from "../../../../core/domain/id.ts";
import { ALL_DECIDUOUS_MONTHS } from "../../../../core/domain/odontogram/eruption.ts";
import {
	CONDITIONS,
	isToldByPlace,
	MARK_KIND_LABELS,
	type MarkKind,
	markText,
	type PlacePresence,
	presenceOf,
	surfacesText,
	TOOTH_CONDITIONS,
	type ToothCondition,
	toothState,
} from "../../../../core/domain/odontogram/marks.ts";
import {
	deciduousAt,
	isDeciduous,
	permanentAt,
	SURFACES,
	type Surface,
	surfaceName,
	type Tooth,
	toothName,
} from "../../../../core/domain/odontogram/teeth.ts";
import { monthsOld } from "../../../../core/domain/patient.ts";
import type { ToothRecordListItem } from "../../../../core/ports/tooth-record.ts";
import type { AddToothMarkInput } from "../../../../core/use-cases/tooth-records.ts";
import {
	markTooth,
	savePlace,
	voidMark,
} from "../../../../server/tooth-records.functions.ts";
import { TOOTH_TITLE, type ToothSaving } from "./-use-tooth-saving.ts";

const route = getRouteApi("/$clinic/pacientes/$patientId/");

const TOOTH_LOG = "tooth-log";
const BITING: Surface[] = ["biting"];

interface ToothPanelProps {
	tooth: Tooth;
	/** The teeth on the chart, for "previous" and "next". */
	order: readonly Tooth[];
	/** False on an inactive patient: the odontogram is only read. */
	active: boolean;
	saving: ToothSaving;
	onChoose: (tooth: Tooth) => void;
	/** Shows a tooth that is not on the chart now, in the view that has it. */
	onSee: (tooth: Tooth) => void;
}

/** One tooth: what is in its place, how it stands, a new mark and what came before. */
export function ToothPanel(props: ToothPanelProps) {
	const { teeth: marks } = route.useLoaderData();
	const { tooth, order, active, onChoose } = props;
	const { today } = useClinicOptions();
	const { dia } = route.useSearch();
	const [date, setDate] = useState<IsoDate>(dia && dia <= today ? dia : today);
	/** The surfaces are of one tooth; the condition and the date go on to the next. */
	const [picked, setPicked] = useState<{ tooth: Tooth; surfaces: Surface[] }>();
	const surfaces = picked?.tooth === tooth ? picked.surfaces : BITING;
	const [condition, setCondition] = useState<ToothCondition>("caries");
	const state = toothState(marks, tooth);
	const canMark = active && state.presence === "present";
	const byFace = canMark && !CONDITIONS[condition].whole;

	function step(by: number) {
		const next = order[(order.indexOf(tooth) + by + order.length) % order.length];
		if (next !== undefined) onChoose(next);
	}
	const toggle = (surface: Surface) =>
		setPicked({
			tooth,
			surfaces: surfaces.includes(surface)
				? surfaces.filter((other) => other !== surface)
				: [...surfaces, surface],
		});

	return (
		<section
			aria-label={`Dente ${tooth}`}
			className="flex min-w-0 flex-col gap-4 rounded-lg border p-4 lg:flex-1"
		>
			<div className="flex items-start justify-between gap-3">
				<div aria-live="polite">
					<h3
						id={TOOTH_TITLE}
						tabIndex={-1}
						className="text-lg font-medium outline-none"
					>
						Dente {tooth}
					</h3>
					<p className="text-sm text-muted-foreground">{toothName(tooth)}</p>
				</div>
				<div className="flex gap-2">
					<Button
						size="icon"
						variant="outline"
						aria-label="Dente anterior"
						onClick={() => step(-1)}
					>
						<ChevronLeft aria-hidden="true" />
					</Button>
					<Button
						size="icon"
						variant="outline"
						aria-label="Próximo dente"
						onClick={() => step(1)}
					>
						<ChevronRight aria-hidden="true" />
					</Button>
				</div>
			</div>
			{active ? <PlaceChoice {...props} /> : null}
			<ToothViews
				tooth={tooth}
				state={state}
				surfaces={byFace ? surfaces : []}
				onSurface={byFace ? toggle : undefined}
			/>
			{canMark ? (
				<NewMark
					{...props}
					condition={condition}
					onCondition={setCondition}
					date={date}
					onDate={setDate}
					surfaces={surfaces}
					onSurface={toggle}
				/>
			) : null}
			{active && state.presence === "unerupted" ? (
				<NeverCame {...props} date={date} onDate={setDate} />
			) : null}
			<ToothLog {...props} />
		</section>
	);
}

type PlaceValue = "deciduous" | "both" | "permanent" | "none" | "unerupted";

/** How a place stands, as one of the choices. */
function placeValue(
	{ deciduous, permanent }: PlacePresence,
	hasDeciduous: boolean,
): PlaceValue {
	if (!hasDeciduous && permanent === "unerupted") return "unerupted";
	if (permanent === "present") {
		return hasDeciduous && deciduous === "present" ? "both" : "permanent";
	}
	if (!hasDeciduous || deciduous === "missing") return "none";
	return deciduous === "present" ? "deciduous" : "unerupted";
}

function placeChoices(
	place: Tooth,
	before: Tooth | null,
	now: PlaceValue,
	isBaby: boolean,
): Choice<PlaceValue>[] {
	if (before === null) {
		return [
			{ value: "unerupted", label: "Ainda não nasceu" },
			{ value: "permanent", label: "Nasceu" },
			// Told as a mark on the tooth; here only when it is so.
			...(now === "none" ? [{ value: "none" as const, label: "Ausente" }] : []),
		];
	}
	const toCome = { value: "unerupted" as const, label: `O ${before} ainda não nasceu` };
	return [
		...(isBaby || now === "unerupted" ? [toCome] : []),
		{ value: "deciduous", label: `Só o ${before} (leite)` },
		{ value: "both", label: `${before} e ${place} juntos` },
		{ value: "permanent", label: `Só o ${place} (permanente)` },
		{ value: "none", label: "Nenhum" },
	];
}

/** "Nesta posição, hoje": the deciduous tooth, the permanent one, both or none. */
function PlaceChoice({ tooth, saving, onChoose }: ToothPanelProps) {
	const { teeth: marks, patient } = route.useLoaderData();
	const { clinic: clinicSlug } = route.useParams();
	const { today } = useClinicOptions();
	const place = permanentAt(tooth);
	const before = deciduousAt(place);
	const held: PlacePresence = {
		deciduous: before === null ? "unerupted" : presenceOf(marks, before),
		permanent: presenceOf(marks, place),
	};
	const now = placeValue(held, before !== null);
	const { birthDate } = patient;
	const isBaby =
		birthDate !== null &&
		birthDate <= today &&
		monthsOld(birthDate, today) < ALL_DECIDUOUS_MONTHS;

	async function pick(value: PlaceValue) {
		if (value === now) return;
		// Told as not there, a permanent tooth already lost is still a lost one.
		const isLost = before !== null && held.permanent === "missing";
		const permanent =
			value === "permanent" || value === "both"
				? "present"
				: isLost
					? "missing"
					: "unerupted";
		const deciduous =
			value === "deciduous" || value === "both"
				? "present"
				: value === "unerupted"
					? "unerupted"
					: "missing";
		const presence: PlacePresence = { deciduous, permanent };
		const input = { patientId: patient.id, place, ...presence };
		const saved = await saving.run(
			() => savePlace({ data: { clinicSlug, input } }),
			"Posição atualizada.",
		);
		if (!saved) return;
		// Follow what is there now: the tooth shown may have just left the mouth.
		if (before !== null && (value === "deciduous" || value === "unerupted")) {
			onChoose(before);
		}
		if (value === "permanent" || value === "none") onChoose(place);
	}

	return (
		<ChoiceChips
			legend="Nesta posição, hoje"
			choices={placeChoices(place, before, now, isBaby)}
			isOn={(value) => value === now}
			onPick={pick}
			disabled={saving.pending}
		/>
	);
}

/** Whether a tooth erupted is told by place, not as a mark. */
const MARKABLE = TOOTH_CONDITIONS.filter((condition) => !isToldByPlace(condition));

type NewMarkInput = Omit<AddToothMarkInput, "id" | "patientId">;

/** Sends a mark; the same one sent again after a lost answer goes with the same id. */
function useRegister(saving: ToothSaving) {
	const { patient } = route.useLoaderData();
	const { clinic: clinicSlug } = route.useParams();
	const attempt = useRef({ content: "", id: "" });
	return async (mark: NewMarkInput) => {
		const content = JSON.stringify(mark);
		if (attempt.current.content !== content) attempt.current = { content, id: newId() };
		const input = { ...mark, patientId: patient.id, id: attempt.current.id };
		const saved = await saving.run(
			() => markTooth({ data: { clinicSlug, input } }),
			"Marcação registrada.",
		);
		if (!saved) return;
		attempt.current = { content: "", id: "" };
	};
}

/** A tooth that has not erupted: nothing to mark, but it may never come. */
function NeverCame({
	tooth,
	date,
	onDate,
	saving,
}: ToothPanelProps & { date: IsoDate; onDate: (date: IsoDate) => void }) {
	const register = useRegister(saving);
	const mark = {
		date,
		tooth,
		condition: "missing",
		kind: "found",
	} as const;
	return (
		<div className="flex flex-col items-start gap-2">
			<Hint>
				Ainda não nasceu. Quando nascer, marque em “Nesta posição, hoje”. Se não se
				formou ou já foi perdido, marque como ausente.
			</Hint>
			<OtherDay
				date={date}
				onToday={(today) => {
					onDate(today);
					document.getElementById(TOOTH_TITLE)?.focus({ preventScroll: true });
				}}
			/>
			<Button
				size="sm"
				variant="outline"
				aria-disabled={saving.pending}
				onClick={() =>
					saving.pending ? undefined : register({ ...mark, surfaces: [] })
				}
			>
				Marcar o {tooth} como ausente
			</Button>
		</div>
	);
}

function NewMark({
	tooth,
	saving,
	condition,
	onCondition,
	date,
	onDate,
	surfaces,
	onSurface,
}: ToothPanelProps & {
	condition: ToothCondition;
	onCondition: (condition: ToothCondition) => void;
	date: IsoDate;
	onDate: (date: IsoDate) => void;
	surfaces: readonly Surface[];
	onSurface: (surface: Surface) => void;
}) {
	const { today } = useClinicOptions();
	const [chosenKind, setKind] = useState<MarkKind>("found");
	const { whole, kinds } = CONDITIONS[condition];
	const kind = kinds.includes(chosenKind) ? chosenKind : (kinds[0] as MarkKind);
	const register = useRegister(saving);
	const when = useRef<HTMLFieldSetElement>(null);
	const refusal = useRefusal(when);
	const mark = { date, tooth, surfaces: whole ? [] : [...surfaces], condition, kind };

	return (
		<>
			<ChoiceChips
				legend="Condição"
				choices={MARKABLE.map((value) => ({
					value,
					label: `${CONDITIONS[value].label} (${CONDITIONS[value].tag})`,
					color: MARK_COLORS[value],
				}))}
				isOn={(value) => value === condition}
				onPick={onCondition}
			/>
			{whole ? null : (
				<ChoiceChips
					legend="Onde"
					choices={SURFACES.map((value) => ({
						value,
						label: surfaceName(tooth, value),
					}))}
					isOn={(value) => surfaces.includes(value)}
					onPick={onSurface}
				/>
			)}
			{kinds.length > 1 ? (
				<ChoiceChips
					legend="Tipo"
					choices={kinds.map((value) => ({ value, label: MARK_KIND_LABELS[value] }))}
					isOn={(value) => value === kind}
					onPick={setKind}
				/>
			) : null}
			<fieldset
				ref={when}
				onChange={(event) => refusal.edited(event.target)}
				className="flex flex-wrap items-end gap-3"
			>
				<FieldErrorsProvider value={refusal.fieldErrors}>
					<FormField label="Data" htmlFor="mark-date">
						<FormInput
							id="mark-date"
							data-missing="Informe a data."
							type="date"
							required
							max={today}
							value={date}
							onChange={(event) => onDate(event.currentTarget.value)}
						/>
					</FormField>
				</FieldErrorsProvider>
				<OtherDay
					date={date}
					onToday={(now) => {
						onDate(now);
						document.getElementById("mark-date")?.focus({ preventScroll: true });
					}}
				/>
			</fieldset>
			{isDeciduous(tooth) && condition === "missing" ? (
				<Hint>
					O permanente não aparece sozinho: quando nascer, marque em “Nesta posição,
					hoje”.
				</Hint>
			) : null}
			{/* `mark-bar`: always in sight above the menu of a phone (styles.css). */}
			<div className="mark-bar flex flex-wrap items-center gap-x-3 gap-y-2">
				<MarkSummary {...mark} today={today} />
				<Button
					aria-describedby={MARK_SUMMARY}
					className="max-md:grow"
					aria-disabled={saving.pending}
					onClick={() => {
						if (!saving.pending && !refusal.refuseInvalid()) register(mark);
					}}
				>
					{saving.pending ? "Registrando…" : "Registrar marcação"}
				</Button>
			</div>
		</>
	);
}

const MARK_SUMMARY = "mark-summary";

/**
 * Phone: everything the button beside it records, since the choices may be out
 * of sight. Nothing of it is ever cut.
 *
 * Example: "Dente 14 · Cárie, oclusal" and, below, "Encontrado · 10/03/2027".
 */
function MarkSummary({
	tooth,
	condition,
	surfaces,
	kind,
	date,
	today,
}: NewMarkInput & { today: IsoDate }) {
	const { label, whole } = CONDITIONS[condition];
	const isAll = surfaces.length === SURFACES.length;
	const where = isAll ? "todas as faces" : surfacesText(tooth, surfaces);
	return (
		<p
			id={MARK_SUMMARY}
			className="min-w-0 grow-[999] basis-40 text-sm wrap-anywhere md:hidden print:hidden"
		>
			<strong className="font-semibold">Dente {tooth}</strong> · {label}
			{whole ? null : `, ${where || "nenhuma face"}`}{" "}
			<span className="block">
				<span className="sr-only">· </span>
				<strong className="font-semibold">{MARK_KIND_LABELS[kind]}</strong>
				{date === today || date === "" ? null : (
					<span className="font-medium text-status-partial-foreground">
						{" · "}
						{formatDate(date)}
					</span>
				)}
			</span>
		</p>
	);
}

/** The date goes on from one tooth to the next: one that is not today is said. */
function OtherDay({
	date,
	onToday,
}: {
	date: IsoDate;
	onToday: (today: IsoDate) => void;
}) {
	const { today } = useClinicOptions();
	if (date === "" || date === today) return null;
	return (
		<div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-status-partial px-3 py-1 text-sm text-status-partial-foreground">
			<p>
				Data diferente de hoje: <strong>{formatDate(date)}</strong>
			</p>
			<button
				type="button"
				onClick={() => onToday(today)}
				className="tap-height font-semibold underline underline-offset-4"
			>
				Usar hoje
			</button>
		</div>
	);
}

function Hint({ children }: { children: ReactNode }) {
	return <p className="text-sm text-muted-foreground">{children}</p>;
}

/** "Evolução deste dente": every mark, the newest first; the voided ones struck out. */
function ToothLog({ tooth, order, active, saving, onSee }: ToothPanelProps) {
	const { teeth: marks } = route.useLoaderData();
	const { clinic: clinicSlug } = route.useParams();
	const log = marks
		.filter((mark) => mark.tooth === tooth)
		.reverse()
		.sort((a, b) => b.date.localeCompare(a.date));

	const hidden = hiddenTooth(marks, tooth, order);

	async function strikeOut(id: string) {
		const saved = await saving.run(
			() => voidMark({ data: { clinicSlug, input: { id } } }),
			"Marcação anulada.",
		);
		// The button went away: stay by the list, not at the top of the panel.
		if (saved) document.getElementById(TOOTH_LOG)?.focus({ preventScroll: true });
	}

	return (
		<div className="flex flex-col gap-2">
			<h4 id={TOOTH_LOG} tabIndex={-1} className="text-sm font-medium outline-none">
				Evolução deste dente
			</h4>
			{log.length === 0 ? <Hint>Nenhuma marcação.</Hint> : null}
			<ul className="flex flex-col gap-2">
				{log.map((mark) => (
					<li
						key={mark.id}
						className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm"
					>
						<div className="min-w-0">
							<p className={`font-medium ${mark.voidedOn ? "line-through" : ""}`}>
								{markText(mark)}
							</p>
							<p className="wrap-anywhere text-muted-foreground">{markOrigin(mark)}</p>
						</div>
						{active && mark.voidedOn === null && !isToldByPlace(mark.condition) ? (
							<Button
								size="sm"
								variant="outline"
								aria-label={`Anular ${markText(mark)} de ${formatDate(mark.date)}`}
								aria-disabled={saving.pending}
								onClick={() => (saving.pending ? undefined : strikeOut(mark.id))}
							>
								Anular
							</Button>
						) : null}
					</li>
				))}
			</ul>
			{hidden === null ? null : (
				<Button
					size="sm"
					variant="outline"
					className="self-start"
					onClick={() => {
						onSee(hidden);
						document.getElementById(TOOTH_TITLE)?.focus();
					}}
				>
					Ver a evolução do {hidden}
				</Button>
			)}
		</div>
	);
}

/** The other tooth of the place, when it has a story and is not on the chart. */
function hiddenTooth(
	marks: readonly ToothRecordListItem[],
	tooth: Tooth,
	order: readonly Tooth[],
): Tooth | null {
	const other = isDeciduous(tooth) ? permanentAt(tooth) : deciduousAt(tooth);
	if (other === null || order.includes(other)) return null;
	const hasStory = marks.some(
		(mark) => mark.tooth === other && !isToldByPlace(mark.condition),
	);
	return hasStory ? other : null;
}

/** "Feito em 15/03/2027 por Pessoa Teste · anulada em 16/03/2027 por Outra Pessoa". */
function markOrigin(mark: ToothRecordListItem): string {
	const by = (name: string | null) => (name ? ` por ${name}` : "");
	const made = `${MARK_KIND_LABELS[mark.kind]} em ${formatDate(mark.date)}${by(mark.authorName)}`;
	if (mark.voidedOn === null) return made;
	return `${made} · anulada em ${formatDate(mark.voidedOn)}${by(mark.voidedByName)}`;
}
