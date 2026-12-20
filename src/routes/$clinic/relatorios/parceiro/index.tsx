import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Printer } from "lucide-react";
import { ClinicNotFound } from "../../../../components/clinic-not-found.tsx";
import { MonthPicker } from "../../../../components/month-picker.tsx";
import { OptionSelect } from "../../../../components/option-select.tsx";
import { PageHeader } from "../../../../components/page-header.tsx";
import { Button } from "../../../../components/ui/button.tsx";
import { Label } from "../../../../components/ui/label.tsx";
import { Switch } from "../../../../components/ui/switch.tsx";
import { useClinicOptions } from "../../../../components/use-clinic.ts";
import { useSearchFilters } from "../../../../components/use-search-filters.ts";
import { monthOf } from "../../../../core/domain/dates.ts";
import { printPage } from "../../../../lib/print-page.ts";
import {
	getPartnerStatement,
	getPartnerTransfers,
} from "../../../../server/partner-reports.functions.ts";
import { TransfersOverview } from "./-overview.tsx";
import { ReportPrintStyle } from "./-print-style.tsx";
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
	component: PartnerReportPage,
	notFoundComponent: ClinicNotFound,
});

function PartnerReportPage() {
	const { month, transfers, report } = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const search = Route.useSearch();
	const options = useClinicOptions();
	const navigate = useNavigate();
	const { shown, show } = useSearchFilters<PartnerReportSearch>(
		{ month, partner: search.partner, names: search.names },
		(next) =>
			navigate({
				to: "/$clinic/relatorios/parceiro",
				params: { clinic },
				search: next,
				replace: true,
			}),
	);

	return (
		<section className="flex flex-col gap-4">
			<ReportPrintStyle />
			{/* The screen's title and button stay off the paper; the report has its own heading. */}
			<div className="print:hidden">
				<PageHeader
					title="Relatório do parceiro"
					description="Comissões dos recebimentos do mês e material dos atendimentos do mês."
				>
					{report ? (
						<Button size="sm" onClick={printPage}>
							<Printer aria-hidden="true" />
							Imprimir / salvar PDF
						</Button>
					) : null}
				</PageHeader>
			</div>
			<ReportControls
				shown={{ ...shown, month: shown.month ?? month }}
				currentMonth={monthOf(options.today)}
				partners={options.partners}
				onChange={show}
			/>
			{report ? <PartnerStatement clinic={clinic} report={report} /> : null}
			{transfers ? <TransfersOverview clinic={clinic} transfers={transfers} /> : null}
		</section>
	);
}

/** Month, partner and the "hide names" option; none of it goes to paper. */
function ReportControls({
	shown,
	currentMonth,
	partners,
	onChange,
}: {
	shown: PartnerReportSearch & { month: string };
	currentMonth: string;
	partners: { id: string; name: string; active: boolean }[];
	onChange: (changes: Partial<PartnerReportSearch>) => void;
}) {
	return (
		<div className="flex flex-col gap-3 print:hidden">
			<MonthPicker
				month={shown.month}
				currentMonth={currentMonth}
				onChange={(month) => onChange({ month })}
			/>
			<OptionSelect
				aria-label="Parceiro"
				value={shown.partner ?? ""}
				emptyLabel="Todos os parceiros"
				options={partners.map((partner) => ({
					value: partner.id,
					label: partner.active ? partner.name : `${partner.name} (inativo)`,
				}))}
				onChange={(event) =>
					onChange({ partner: event.currentTarget.value || undefined })
				}
			/>
			{shown.partner ? (
				<div className="flex items-center gap-2">
					<Switch
						id="report-hide-names"
						checked={shown.names === "initials"}
						onCheckedChange={(hide) =>
							onChange({ names: hide ? "initials" : undefined })
						}
					/>
					<Label htmlFor="report-hide-names">Ocultar nomes dos pacientes</Label>
				</div>
			) : null}
		</div>
	);
}
