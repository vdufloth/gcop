import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { PageHeader } from "../../../components/page-header.tsx";
import { ScrollTabsList, TabPanel } from "../../../components/scroll-tabs.tsx";
import { Tabs, TabsTrigger } from "../../../components/ui/tabs.tsx";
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

/** The tabs of the screen; `?tab=` opens one of them. */
const TABS = [
	"clinic",
	"partners",
	"payers",
	"procedures",
	"payment-methods",
	"chart",
	"members",
] as const;

interface SettingsSearch {
	/** Absent for the first one. */
	tab?: (typeof TABS)[number];
}

/** The tab named in the address; undefined for the first one or for anything else. */
function tabFromSearch(value: unknown): SettingsSearch["tab"] {
	const tab = TABS.find((each) => each === value);
	return tab === TABS[0] ? undefined : tab;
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
	const { shown, show } = useSearchFilters<SettingsSearch>(
		Route.useSearch(),
		(next, how) =>
			navigate({
				to: "/$clinic/configuracoes",
				params: { clinic },
				search: next,
				...how,
			}),
	);

	return (
		<section>
			<PageHeader title="Configurações" />
			<Tabs
				value={shown.tab ?? TABS[0]}
				onValueChange={(tab) => show({ tab: tabFromSearch(tab) })}
			>
				<ScrollTabsList aria-label="Áreas das configurações">
					<TabsTrigger value="clinic">Clínica</TabsTrigger>
					<TabsTrigger value="partners">Parceiros</TabsTrigger>
					<TabsTrigger value="payers">Pagadores</TabsTrigger>
					<TabsTrigger value="procedures">Procedimentos</TabsTrigger>
					<TabsTrigger value="payment-methods">Formas de pagamento</TabsTrigger>
					<TabsTrigger value="chart">Plano de contas</TabsTrigger>
					<TabsTrigger value="members">Usuários</TabsTrigger>
				</ScrollTabsList>
				<TabPanel value="clinic" className="mt-4 flex flex-col gap-8">
					<ClinicForm clinic={clinic} settings={settings.clinic} />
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
