import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Printer, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { ClinicNotFound } from "../../../../components/clinic-not-found.tsx";
import { MonthPicker } from "../../../../components/month-picker.tsx";
import { OptionSelect } from "../../../../components/option-select.tsx";
import { PageHeader } from "../../../../components/page-header.tsx";
import { Button } from "../../../../components/ui/button.tsx";
import { Label } from "../../../../components/ui/label.tsx";
import { Switch } from "../../../../components/ui/switch.tsx";
import {
	useClinicOptions,
	useReportChoices,
} from "../../../../components/use-clinic.ts";
import { useSearchFilters } from "../../../../components/use-search-filters.ts";
import { monthOf } from "../../../../core/domain/dates.ts";
import type { PartnerReportView } from "../../../../core/use-cases/partner-reports.ts";
import { clinicHead } from "../../../../lib/page-title.ts";
import { printPage } from "../../../../lib/print-page.ts";
import { shareOrCopy } from "../../../../lib/share-text.ts";
import { toast } from "../../../../lib/toasts.ts";
import {
	getPartnerStatement,
	getPartnerTransfers,
} from "../../../../server/partner-reports.functions.ts";
import { TransfersOverview } from "./-overview.tsx";
import { ReportPrintStyle } from "./-print-style.tsx";
import { reportRunningHead, reportShareText, reportTitle } from "./-report-labels.ts";
import { type PartnerReportSearch, partnerReportSearch } from "./-report-search.ts";
import { PartnerStatement } from "./-statement.tsx";

export const Route = createFileRoute("/$clinic/relatorios/parceiro/")({
	validateSearch: partnerReportSearch,
	loaderDeps: ({ search }) => search,
	// Without a partner: every partner's total. With one: that partner's report
	// (an id that is not of this clinic answers "not found").
	loader: async ({ params, deps }) => {
		const clinicSlug = params.clinic;
		if (deps.partner === undefined) {
			const input = { month: deps.month };
			const transfers = await getPartnerTransfers({ data: { clinicSlug, input } });
			return { month: transfers.month, transfers, report: null };
		}
		const input = {
			month: deps.month,
			partnerId: deps.partner,
			hidePatientNames: deps.names === "initials",
		};
		const report = await getPartnerStatement({ data: { clinicSlug, input } });
		return { month: report.month, transfers: null, report };
	},
	// A partner's report is titled by partner and month: the browser suggests
	// the tab's title as the name of the saved PDF.
	head: ({ match, loaderData }) =>
		loaderData?.report
			? { meta: [{ title: reportTitle(loaderData.report) }] }
			: clinicHead("Relatório do parceiro", match),
	component: PartnerReportPage,
	notFoundComponent: ClinicNotFound,
});

function PartnerReportPage() {
	const { month, transfers, report } = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const search = Route.useSearch();
	const options = useClinicOptions();
	const navigate = useNavigate();
	const names = useRememberedNames();
	const { shown, show } = useSearchFilters<PartnerReportSearch>(
		{ month, partner: search.partner, names: search.names },
		(next, how) =>
			navigate({
				to: "/$clinic/relatorios/parceiro",
				params: { clinic },
				search: next,
				...how,
			}),
		{ steps: ["month", "partner"] },
	);

	/** The overview has no names to hide: the option leaves the address with the partner. */
	function showPartner(partner: string | undefined) {
		show({ partner, names: partner ? names.preferred : undefined });
	}

	function showNames(chosen: PartnerReportSearch["names"]) {
		names.remember(chosen);
		show({ names: chosen });
	}

	return (
		<section className="flex flex-col gap-4">
			{report ? <ReportPrintStyle runningHead={reportRunningHead(report)} /> : null}
			{/* The screen's title and buttons stay off the paper; the report has its own heading. */}
			<div className="print:hidden">
				<PageHeader
					title="Relatório do parceiro"
					description="Comissões dos recebimentos do mês e material dos atendimentos do mês."
				>
					{report ? <ReportActions report={report} /> : null}
				</PageHeader>
			</div>
			<ReportControls
				shown={{ ...shown, month: shown.month ?? month }}
				currentMonth={monthOf(options.today)}
				partners={options.partners}
				onMonth={(picked) => show({ month: picked })}
				onPartner={showPartner}
				onNames={showNames}
			/>
			{report ? <PartnerStatement report={report} /> : null}
			{transfers ? (
				<TransfersOverview
					clinic={clinic}
					transfers={transfers}
					names={names.preferred}
				/>
			) : null}
		</section>
	);
}

/**
 * How this user last chose to see patients on the report, on this device
 * (full names until chosen otherwise). Read after the page is in the browser:
 * the server has no device.
 */
function useRememberedNames(): {
	preferred: PartnerReportSearch["names"];
	remember: (names: PartnerReportSearch["names"]) => void;
} {
	const choices = useReportChoices();
	const [preferred, setPreferred] = useState<PartnerReportSearch["names"]>(undefined);
	useEffect(() => {
		setPreferred(choices.read().hidePatientNames ? "initials" : undefined);
	}, [choices]);

	function remember(names: PartnerReportSearch["names"]) {
		choices.remember({ hidePatientNames: names === "initials" });
		setPreferred(names);
	}

	return { preferred, remember };
}

/** "Compartilhar" (the totals, as a short text) and "Imprimir / salvar PDF". */
function ReportActions({ report }: { report: PartnerReportView }) {
	async function share() {
		const shared = { title: reportTitle(report), text: reportShareText(report) };
		const outcome = await shareOrCopy(navigator, shared);
		if (outcome === "copied") toast.success("Resumo copiado. Cole onde quiser enviar.");
		if (outcome === "failed")
			toast.error("Não foi possível compartilhar neste aparelho.");
	}

	return (
		<div className="flex min-w-0 flex-wrap gap-2">
			<Button size="sm" variant="outline" onClick={share}>
				<Share2 aria-hidden="true" />
				Compartilhar
			</Button>
			<Button size="sm" onClick={printPage}>
				<Printer aria-hidden="true" />
				Imprimir / salvar PDF
			</Button>
		</div>
	);
}

/** Month, partner and the "hide names" option; none of it goes to paper. */
function ReportControls({
	shown,
	currentMonth,
	partners,
	onMonth,
	onPartner,
	onNames,
}: {
	shown: PartnerReportSearch & { month: string };
	currentMonth: string;
	partners: { id: string; name: string; active: boolean }[];
	onMonth: (month: string) => void;
	onPartner: (partner: string | undefined) => void;
	onNames: (names: PartnerReportSearch["names"]) => void;
}) {
	return (
		<div className="flex flex-col gap-3 print:hidden">
			<MonthPicker month={shown.month} currentMonth={currentMonth} onChange={onMonth} />
			<OptionSelect
				aria-label="Parceiro"
				value={shown.partner ?? ""}
				emptyLabel="Todos os parceiros"
				options={partners.map((partner) => ({
					value: partner.id,
					label: partner.active ? partner.name : `${partner.name} (inativo)`,
				}))}
				onChange={(event) => onPartner(event.currentTarget.value || undefined)}
			/>
			{shown.partner ? (
				<div className="flex items-center gap-2">
					<Switch
						id="report-hide-names"
						checked={shown.names === "initials"}
						onCheckedChange={(hide) => onNames(hide ? "initials" : undefined)}
					/>
					<Label htmlFor="report-hide-names">Ocultar nomes dos pacientes</Label>
				</div>
			) : null}
		</div>
	);
}
