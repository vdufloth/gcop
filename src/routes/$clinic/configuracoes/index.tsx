import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { FormField } from "../../../components/form-field.tsx";
import { OptionSelect } from "../../../components/option-select.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { ScrollTabsList, TabPanel } from "../../../components/scroll-tabs.tsx";
import { Tabs, TabsTrigger } from "../../../components/ui/tabs.tsx";
import { confirmDiscard } from "../../../components/use-dirty-guard.ts";
import { useSearchFilters } from "../../../components/use-search-filters.ts";
import { clinicHead } from "../../../lib/page-title.ts";
import {
	addPaymentMethod,
	addProcedure,
	getSettings,
	savePaymentMethod,
	saveProcedure,
	togglePaymentMethod,
	toggleProcedure,
} from "../../../server/settings.functions.ts";
import { ChartOfAccountsList } from "./-chart-of-accounts.tsx";
import { ClinicForm } from "./-clinic-form.tsx";
import { LogoForm } from "./-logo-form.tsx";
import { MembersList } from "./-members.tsx";
import { NameList } from "./-name-list.tsx";
import { PartnersList } from "./-partners.tsx";
import { PayersList } from "./-payers.tsx";

/** The areas of the screen; `?tab=` opens one of them. */
const AREAS = [
	{ value: "clinic", label: "Clínica" },
	{ value: "partners", label: "Parceiros" },
	{ value: "payers", label: "Pagadores" },
	{ value: "procedures", label: "Procedimentos" },
	{ value: "payment-methods", label: "Formas de pagamento" },
	{ value: "chart", label: "Plano de contas" },
	{ value: "members", label: "Usuários" },
] as const;
const FIRST_AREA = AREAS[0].value;

interface SettingsSearch {
	/** Absent for the first one. */
	tab?: (typeof AREAS)[number]["value"];
}

/** The tab named in the address; undefined for the first one or for anything else. */
function tabFromSearch(value: unknown): SettingsSearch["tab"] {
	const tab = AREAS.find((each) => each.value === value)?.value;
	return tab === FIRST_AREA ? undefined : tab;
}

export const Route = createFileRoute("/$clinic/configuracoes/")({
	validateSearch: (search: Record<string, unknown>): SettingsSearch => ({
		tab: tabFromSearch(search.tab),
	}),
	loader: ({ params }) => getSettings({ data: { clinicSlug: params.clinic } }),
	head: ({ match }) => clinicHead("Configurações", match),
	component: Settings,
});

function Settings() {
	const settings = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const navigate = useNavigate();
	const [editing, setEditing] = useState(false);
	const { shown, show } = useSearchFilters<SettingsSearch>(
		Route.useSearch(),
		(next, how) =>
			navigate({
				to: "/$clinic/configuracoes",
				params: { clinic },
				search: next,
				...how,
				// `showArea` has asked, and an open dialog covers the areas.
				ignoreBlocker: true,
			}),
	);
	const area = shown.tab ?? FIRST_AREA;

	/** The area changes at once, before the address: what was typed is asked about here. */
	function showArea(next: string) {
		if (editing && !confirmDiscard()) return;
		show({ tab: tabFromSearch(next) });
	}

	return (
		<section>
			<PageHeader title="Configurações" />
			<Tabs
				value={area}
				onValueChange={showArea}
				// A refused tab still gets the focus, which must not ask again.
				activationMode={editing ? "manual" : "automatic"}
			>
				{/* Seven tabs do not fit a phone or an upright tablet: there, a list to choose from. */}
				<div className="lg:hidden">
					<FormField label="Área" htmlFor="settings-area">
						<OptionSelect
							id="settings-area"
							value={area}
							onChange={(event) => showArea(event.target.value)}
							options={[...AREAS]}
						/>
					</FormField>
				</div>
				<div className="hidden lg:block">
					<ScrollTabsList aria-label="Áreas das configurações">
						{AREAS.map(({ value, label }) => (
							<TabsTrigger key={value} value={value}>
								{label}
							</TabsTrigger>
						))}
					</ScrollTabsList>
				</div>
				<TabPanel value="clinic" className="mt-4 flex flex-col gap-8">
					<ClinicForm
						clinic={clinic}
						settings={settings.clinic}
						onEditing={setEditing}
					/>
					<LogoForm
						clinic={clinic}
						clinicName={settings.clinic.name}
						logoUrl={settings.logoUrl}
					/>
				</TabPanel>
				<TabPanel value="partners" className="mt-4">
					<PartnersList clinic={clinic} partners={settings.partners} />
				</TabPanel>
				<TabPanel value="payers" className="mt-4">
					<PayersList clinic={clinic} payers={settings.payers} />
				</TabPanel>
				<TabPanel value="procedures" className="mt-4">
					<NameList
						clinic={clinic}
						items={settings.procedures}
						labels={{
							title: "Procedimentos",
							add: "Novo procedimento",
							edit: "Editar procedimento",
							editVerb: "Editar",
							empty: "Nenhum procedimento cadastrado.",
							reactivated: "Procedimento reativado.",
							deactivated: "Procedimento desativado.",
						}}
						actions={{
							add: addProcedure,
							save: saveProcedure,
							toggle: toggleProcedure,
						}}
						withPrice
					/>
				</TabPanel>
				<TabPanel value="payment-methods" className="mt-4">
					<NameList
						clinic={clinic}
						items={settings.paymentMethods}
						labels={{
							title: "Formas de pagamento",
							add: "Nova forma de pagamento",
							edit: "Renomear forma de pagamento",
							editVerb: "Renomear",
							empty: "Nenhuma forma de pagamento cadastrada.",
							reactivated: "Forma de pagamento reativada.",
							deactivated: "Forma de pagamento desativada.",
						}}
						actions={{
							add: addPaymentMethod,
							save: savePaymentMethod,
							toggle: togglePaymentMethod,
						}}
					/>
				</TabPanel>
				<TabPanel value="chart" className="mt-4">
					<ChartOfAccountsList clinic={clinic} chart={settings.chart} />
				</TabPanel>
				<TabPanel value="members" className="mt-4">
					<MembersList clinic={clinic} members={settings.members} />
				</TabPanel>
			</Tabs>
		</section>
	);
}
