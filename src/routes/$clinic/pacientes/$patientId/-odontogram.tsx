import { getRouteApi } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { ChoiceChips } from "../../../../components/choice-chips.tsx";
import { MouthChart } from "../../../../components/odontogram/mouth-chart.tsx";
import { Button } from "../../../../components/ui/button.tsx";
import { useClinicOptions } from "../../../../components/use-clinic.ts";
import type { IsoDate } from "../../../../core/domain/dates.ts";
import { newId } from "../../../../core/domain/id.ts";
import {
	ALL_PERMANENT_MONTHS,
	usualAgeText,
} from "../../../../core/domain/odontogram/eruption.ts";
import {
	firstTooth,
	isBlank,
	type MouthView,
	openFilling,
	teethInOrder,
} from "../../../../core/domain/odontogram/marks.ts";
import {
	deciduousAt,
	isDeciduous,
	permanentAt,
	type Tooth,
} from "../../../../core/domain/odontogram/teeth.ts";
import { monthsOld } from "../../../../core/domain/patient.ts";
import type { MouthFilling } from "../../../../core/use-cases/tooth-records.ts";
import { saveMouth, undoMouth } from "../../../../server/tooth-records.functions.ts";
import { ToothPanel } from "./-odontogram-tooth.tsx";
import {
	ODONTOGRAM_TITLE,
	type ToothSaving,
	useToothSaving,
} from "./-use-tooth-saving.ts";

const route = getRouteApi("/$clinic/pacientes/$patientId/");

const VIEWS: { value: MouthView; label: string }[] = [
	{ value: "today", label: "Boca hoje" },
	{ value: "deciduous", label: "Decíduos" },
	{ value: "permanent", label: "Permanentes" },
];

const HINTS: Record<MouthView, string> = {
	today:
		"Os dentes que estão na boca, de leite e permanentes. Toque em um dente e diga o que há naquela posição.",
	deciduous: "Os 20 dentes de leite, de 51 a 85.",
	permanent: "Os 32 dentes permanentes, de 11 a 48.",
};

/** The patient's mouth, tooth by tooth: what is there, what was found and done. */
export function Odontogram({ active }: { active: boolean }) {
	const { teeth: marks } = route.useLoaderData();
	const saving = useToothSaving();
	const [view, setView] = useState<MouthView>("today");
	const [picked, setPicked] = useState<Tooth | null>(null);
	const blank = isBlank(marks);
	const order = teethInOrder(marks, view);
	const chosen = shownTooth(picked, order);

	return (
		<div className="flex flex-col gap-4">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<h2 id={ODONTOGRAM_TITLE} tabIndex={-1} className="font-medium outline-none">
					Odontograma
				</h2>
				{blank ? null : (
					<ChoiceChips
						legend="Dentes mostrados"
						hideLegend
						choices={VIEWS}
						isOn={(value) => value === view}
						onPick={setView}
					/>
				)}
			</div>
			<p className="text-sm text-muted-foreground">
				{blank ? "Odontograma ainda não preenchido." : HINTS[view]}
			</p>
			{active ? (
				<WholeMouth
					blank={blank}
					saving={saving}
					onFilled={() => {
						setView("today");
						setPicked(null);
					}}
				/>
			) : null}
			{blank ? null : (
				<div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-8">
					<section aria-label="Arcadas" className="min-w-0 lg:flex-[1.05]">
						<MouthChart
							marks={marks}
							view={view}
							chosen={chosen}
							onChoose={setPicked}
						/>
					</section>
					<ToothPanel
						tooth={chosen}
						order={order}
						active={active}
						saving={saving}
						onChoose={setPicked}
						onSee={(tooth) => {
							setView(isDeciduous(tooth) ? "deciduous" : "permanent");
							setPicked(tooth);
						}}
					/>
				</div>
			)}
		</div>
	);
}

/** The tooth chosen or, when it just left the mouth, the other one of its place. */
function shownTooth(picked: Tooth | null, order: readonly Tooth[]): Tooth {
	if (picked === null) return firstTooth(order);
	const place = [picked, permanentAt(picked), deciduousAt(picked)];
	return (
		place.find((tooth): tooth is Tooth => tooth !== null && order.includes(tooth)) ??
		firstTooth(order)
	);
}

const FILLINGS = "odontogram-fillings";
const FILL_ALL = "Preencher a boca toda";

/** Shortcuts to tell the whole mouth at once; each tooth is adjusted afterwards. */
function WholeMouth({
	blank,
	saving,
	onFilled,
}: {
	blank: boolean;
	saving: ToothSaving;
	onFilled: () => void;
}) {
	const { patient, teeth: marks } = route.useLoaderData();
	const { today } = useClinicOptions();
	const undoable = openFilling(marks, today);
	/** Once shown, "Desfazer" stays: taking it away would move the page under a finger. */
	const [hasUndo, setHasUndo] = useState(false);
	if (undoable !== null && !hasUndo) setHasUndo(true);
	const { clinic: clinicSlug } = route.useParams();
	const patientId = patient.id;

	/** The same filling sent again after a lost answer goes with the same id. */
	const attempt = useRef<{ filling: MouthFilling; batchId: string } | null>(null);

	async function fill(filling: MouthFilling) {
		if (attempt.current?.filling !== filling) {
			attempt.current = { filling, batchId: newId() };
		}
		const { batchId } = attempt.current;
		const input = { patientId, batchId, filling };
		const saved = await saving.run(
			() => saveMouth({ data: { clinicSlug, input } }),
			"Boca preenchida. Ajuste os dentes que forem diferentes.",
		);
		if (!saved) return;
		attempt.current = null;
		setIsOpen(false);
		onFilled();
	}

	/** Phone: once the mouth is filled, the shortcuts make room for the chart. */
	const [isOpen, setIsOpen] = useState(false);
	const isFolded = !blank && !isOpen;

	const cannotUndo = saving.pending || undoable === null;
	async function undo() {
		if (cannotUndo) return;
		const input = { patientId, batchId: undoable };
		const saved = await saving.run(
			() => undoMouth({ data: { clinicSlug, input } }),
			"Preenchimento desfeito.",
		);
		if (saved) onFilled();
	}

	return (
		<Band>
			{blank ? null : (
				<Button
					size="sm"
					variant="outline"
					className="md:hidden"
					aria-expanded={isOpen}
					aria-controls={FILLINGS}
					onClick={() => setIsOpen(!isOpen)}
				>
					{FILL_ALL}
					<ChevronDown aria-hidden="true" className={isOpen ? "rotate-180" : ""} />
				</Button>
			)}
			<div
				id={FILLINGS}
				className={`flex flex-col items-start gap-3 ${isFolded ? "max-md:hidden" : ""}`}
			>
				<ChoiceChips
					legend={blank ? "Comece pelo que há na boca hoje" : FILL_ALL}
					hideLegend={blank ? false : "phone"}
					choices={fillings(patient.birthDate, today)}
					onPick={fill}
					disabled={saving.pending}
				/>
				<p className="text-sm text-muted-foreground">
					É um ponto de partida: depois, ajuste os dentes que forem diferentes. O que
					você já marcou dente por dente fica.
				</p>
			</div>
			{hasUndo ? (
				<Button
					size="sm"
					variant="outline"
					className="aria-disabled:opacity-50"
					aria-disabled={cannotUndo}
					onClick={undo}
				>
					Desfazer
				</Button>
			) : null}
		</Band>
	);
}

function Band({ children }: { children: ReactNode }) {
	return (
		<div className="flex flex-col items-start gap-3 rounded-lg bg-muted px-4 py-3 max-md:flex-row max-md:flex-wrap">
			{children}
		</div>
	);
}

/** The shortcut by age needs the birth date, and ends when every tooth is permanent. */
function fillings(
	birthDate: IsoDate | null,
	today: IsoDate,
): { value: MouthFilling; label: string }[] {
	const months =
		birthDate === null || birthDate > today ? null : monthsOld(birthDate, today);
	const usual =
		months === null || months >= ALL_PERMANENT_MONTHS
			? []
			: [{ value: "usual" as const, label: `Comum com ${usualAgeText(months)}` }];
	return [
		{ value: "deciduous", label: "Só de leite" },
		...usual,
		{ value: "permanent", label: "Toda permanente" },
	];
}
