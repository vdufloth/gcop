import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "../../../components/empty-state.tsx";
import { MonthPicker } from "../../../components/month-picker.tsx";
import { monthFromSearch } from "../../../components/month-search.ts";
import { PageHeader } from "../../../components/page-header.tsx";
import {
	ReceiptDialog,
	type ReceiptTarget,
	receiptTargetOf,
} from "../../../components/receipt-dialog.tsx";
import {
	DeleteReceiptDialog,
	ReceiptList,
	type ReceiptRow,
} from "../../../components/receipt-list.tsx";
import { StatCards } from "../../../components/stat-cards.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { monthOf } from "../../../core/domain/dates.ts";
import { getEntryDetail } from "../../../server/entries.functions.ts";
import { getReceiptOptions, getReceipts } from "../../../server/receipts.functions.ts";

interface ReceiptsSearch {
	month?: string;
	/** Opens the "registrar recebimento" dialog (shortcut from the home screen). */
	new?: boolean;
}

export const Route = createFileRoute("/$clinic/recebimentos/")({
	validateSearch: (search: Record<string, unknown>): ReceiptsSearch => ({
		month: monthFromSearch(search),
		new: search.new === true || search.new === "true" || undefined,
	}),
	loaderDeps: ({ search }) => ({ month: search.month }),
	loader: async ({ params, deps }) => {
		const clinicSlug = params.clinic;
		const [list, options] = await Promise.all([
			getReceipts({ data: { clinicSlug, input: deps } }),
			getReceiptOptions({ data: { clinicSlug } }),
		]);
		return { list, options };
	},
	component: Receipts,
});

/** A receipt being edited, with the entry's balance loaded for the warning. */
interface EditedReceipt {
	receipt: ReceiptRow;
	target: ReceiptTarget;
}

function Receipts() {
	const { list, options } = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const search = Route.useSearch();
	const navigate = useNavigate();
	const router = useRouter();
	const [edited, setEdited] = useState<EditedReceipt | null>(null);
	const [deleting, setDeleting] = useState<ReceiptRow | null>(null);

	function show(changes: ReceiptsSearch) {
		return navigate({
			to: "/$clinic/recebimentos",
			params: { clinic },
			search: { month: list.month, ...changes },
			replace: true,
		});
	}

	/** The balance is not in the list: fetch the entry before opening the dialog. */
	async function startEditing(receipt: ReceiptRow) {
		try {
			const { entry } = await getEntryDetail({
				data: { clinicSlug: clinic, input: { id: receipt.entryId } },
			});
			const target = receiptTargetOf(entry);
			const balanceCents = target.balanceCents + receipt.amountCents;
			setEdited({ receipt, target: { ...target, balanceCents } });
		} catch {
			toast.error("Não foi possível abrir o recebimento. Tente de novo.");
		}
	}

	const { totals } = list;
	return (
		<section className="flex flex-col gap-4">
			<PageHeader title="Recebimentos">
				<Button size="sm" onClick={() => show({ new: true })}>
					<Plus aria-hidden="true" />
					Registrar recebimento
				</Button>
			</PageHeader>
			<MonthPicker
				month={list.month}
				currentMonth={monthOf(options.today)}
				onChange={(month) => show({ month })}
			/>
			<StatCards
				cards={[
					{ label: "Recebido", valueCents: totals.receivedCents },
					{ label: "Imposto", valueCents: totals.taxCents },
					{ label: "Comissão", valueCents: totals.commissionCents },
					{ label: "Lucro", valueCents: totals.profitCents },
				]}
			/>
			<p className="text-sm text-muted-foreground">
				{totals.count} recebimento(s) no mês. O lucro aqui não desconta material nem
				custos fixos.
			</p>
			{list.receipts.length === 0 ? (
				<EmptyState title="Nenhum recebimento no mês." />
			) : (
				<ReceiptList
					clinic={clinic}
					receipts={list.receipts}
					showEntry
					onEdit={startEditing}
					onDelete={setDeleting}
				/>
			)}
			{search.new ? (
				<ReceiptDialog
					clinic={clinic}
					options={options}
					onClose={() => show({})}
					onSaved={async () => {
						toast.success("Recebimento registrado.");
						await router.invalidate();
					}}
				/>
			) : null}
			{edited ? (
				<ReceiptDialog
					clinic={clinic}
					options={options}
					entry={edited.target}
					receipt={edited.receipt}
					onClose={() => setEdited(null)}
					onSaved={async () => {
						toast.success("Recebimento salvo.");
						await router.invalidate();
					}}
				/>
			) : null}
			<DeleteReceiptDialog
				clinic={clinic}
				receipt={deleting}
				onClose={() => setDeleting(null)}
				onDeleted={() => router.invalidate()}
			/>
		</section>
	);
}
