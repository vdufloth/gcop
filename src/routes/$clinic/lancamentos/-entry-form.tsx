import { useNavigate } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { FormField } from "../../../components/form-field.tsx";
import { OptionSelect } from "../../../components/option-select.tsx";
import { Input } from "../../../components/ui/input.tsx";
import { Textarea } from "../../../components/ui/textarea.tsx";
import type { EntryKind } from "../../../core/domain/entry.ts";
import type { CreateEntryInput, EntryView } from "../../../core/use-cases/entries.ts";
import { addEntry, saveEntry } from "../../../server/entries.functions.ts";
import {
	type EntryDraft,
	type EntryFormOptions,
	type EntryFormStart,
	initialDraft,
	pickable,
	previewTerms,
	readEntryInput,
} from "./-entry-draft.ts";
import {
	AppointmentFields,
	ContractFields,
	FormFooter,
	MoneyTermsFields,
} from "./-entry-form-fields.tsx";
import { ENTRY_KIND_OPTIONS } from "./-entry-kinds.ts";

/**
 * Create and edit form of an entry, with the live preview of tax, commission,
 * transfer and profit. Editing keeps the rates frozen on the entry: the tax
 * rate always, the commission while the partner is the same and nothing is
 * typed in its field.
 */
export function EntryForm({
	clinic,
	options,
	entry,
	start = {},
}: {
	clinic: string;
	options: EntryFormOptions;
	entry?: EntryView;
	start?: EntryFormStart;
}) {
	const navigate = useNavigate();
	const [draft, setDraft] = useState(() => initialDraft(entry, start));
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const change = (changes: Partial<EntryDraft>) =>
		setDraft((current) => ({ ...current, ...changes }));

	const partner = options.partners.find((item) => item.id === draft.partnerId) ?? null;
	const terms = previewTerms(draft, partner, entry, options.taxRateBps);

	async function save(input: CreateEntryInput): Promise<string | { error: string }> {
		if (entry) {
			const result = await saveEntry({
				data: { clinicSlug: clinic, input: { id: entry.id, ...input } },
			});
			return result.ok ? entry.id : { error: result.message };
		}
		const result = await addEntry({ data: { clinicSlug: clinic, input } });
		return result.ok ? result.value.id : { error: result.message };
	}

	async function onSubmit(event: FormEvent<HTMLFormElement>) {
		// The patient dialog's own form bubbles its submit up to here.
		if (event.target !== event.currentTarget) return;
		event.preventDefault();
		const read = readEntryInput(new FormData(event.currentTarget), draft);
		if ("error" in read) return setError(read.error);
		setPending(true);
		setError(null);
		try {
			const saved = await save(read.value);
			if (typeof saved !== "string") return setError(saved.error);
			toast.success(entry ? "Lançamento salvo." : "Lançamento criado.");
			await navigate({
				to: "/$clinic/lancamentos/$entryId",
				params: { clinic, entryId: saved },
			});
		} catch {
			setError("Não foi possível salvar. Tente de novo.");
		} finally {
			setPending(false);
		}
	}

	return (
		<form className="flex max-w-xl flex-col gap-4" onSubmit={onSubmit}>
			<div className="grid gap-4 sm:grid-cols-2">
				<FormField label="Data" htmlFor="entry-date">
					<Input
						id="entry-date"
						name="date"
						type="date"
						defaultValue={entry?.date ?? options.today}
						required
					/>
				</FormField>
				<FormField
					label="Tipo"
					htmlFor="entry-kind"
					hint={entry ? "O tipo não muda depois de criado." : undefined}
				>
					<OptionSelect
						id="entry-kind"
						value={draft.kind}
						disabled={entry !== undefined}
						options={ENTRY_KIND_OPTIONS}
						onChange={(event) =>
							change({ kind: event.currentTarget.value as EntryKind })
						}
					/>
				</FormField>
			</div>
			{draft.kind === "appointment" ? (
				<AppointmentFields
					clinic={clinic}
					patient={draft.patient}
					onPatient={(patient) => change({ patient })}
					procedures={pickable(options.procedures, entry?.procedureId)}
					procedureId={entry?.procedureId ?? ""}
				/>
			) : (
				<ContractFields
					payers={pickable(options.payers, entry?.payerId)}
					payerId={entry?.payerId ?? start.payerId ?? ""}
					description={entry?.description ?? ""}
					durationMinutes={entry?.durationMinutes ?? null}
				/>
			)}
			<MoneyTermsFields
				entry={entry}
				draft={draft}
				change={change}
				partners={pickable(options.partners, entry?.partnerId)}
				hasPartner={partner !== null}
				terms={terms}
			/>
			<FormField label="Observações" htmlFor="entry-notes">
				<Textarea
					id="entry-notes"
					name="notes"
					defaultValue={entry?.notes ?? ""}
					maxLength={2000}
					rows={3}
				/>
			</FormField>
			<FormFooter clinic={clinic} entry={entry} error={error} pending={pending} />
		</form>
	);
}
