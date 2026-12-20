import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "../../../components/page-header.tsx";
import { ScrollTabsList } from "../../../components/scroll-tabs.tsx";
import { Tabs, TabsContent, TabsTrigger } from "../../../components/ui/tabs.tsx";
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
import { ClinicForm } from "./-clinic-form.tsx";
import { LogoForm } from "./-logo-form.tsx";
import { MembersList } from "./-members.tsx";
import { NameList } from "./-name-list.tsx";
import { PartnersList } from "./-partners.tsx";

export const Route = createFileRoute("/$clinic/configuracoes/")({
	loader: ({ params }) => getSettings({ data: { clinicSlug: params.clinic } }),
	head: ({ match }) => clinicHead("Configurações", match),
	component: Settings,
});

function Settings() {
	const settings = Route.useLoaderData();
	const { clinic } = Route.useParams();

	return (
		<section>
			<PageHeader title="Configurações" />
			<Tabs defaultValue="clinic">
				<ScrollTabsList aria-label="Áreas das configurações">
					<TabsTrigger value="clinic">Clínica</TabsTrigger>
					<TabsTrigger value="partners">Parceiros</TabsTrigger>
					<TabsTrigger value="procedures">Procedimentos</TabsTrigger>
					<TabsTrigger value="payment-methods">Formas de pagamento</TabsTrigger>
					<TabsTrigger value="members">Usuários</TabsTrigger>
				</ScrollTabsList>
				<TabsContent value="clinic" className="mt-4 flex flex-col gap-8">
					<ClinicForm clinic={clinic} settings={settings.clinic} />
					<LogoForm
						clinic={clinic}
						clinicName={settings.clinic.name}
						logoVersion={settings.logoVersion}
					/>
				</TabsContent>
				<TabsContent value="partners" className="mt-4">
					<PartnersList clinic={clinic} partners={settings.partners} />
				</TabsContent>
				<TabsContent value="procedures" className="mt-4">
					<NameList
						clinic={clinic}
						items={settings.procedures}
						labels={{
							title: "Procedimentos",
							add: "Novo procedimento",
							edit: "Renomear procedimento",
							empty: "Nenhum procedimento cadastrado.",
							reactivated: "Procedimento reativado.",
							deactivated: "Procedimento desativado.",
						}}
						actions={{
							add: addProcedure,
							rename: saveProcedure,
							toggle: toggleProcedure,
						}}
					/>
				</TabsContent>
				<TabsContent value="payment-methods" className="mt-4">
					<NameList
						clinic={clinic}
						items={settings.paymentMethods}
						labels={{
							title: "Formas de pagamento",
							add: "Nova forma de pagamento",
							edit: "Renomear forma de pagamento",
							empty: "Nenhuma forma de pagamento cadastrada.",
							reactivated: "Forma de pagamento reativada.",
							deactivated: "Forma de pagamento desativada.",
						}}
						actions={{
							add: addPaymentMethod,
							rename: savePaymentMethod,
							toggle: togglePaymentMethod,
						}}
					/>
				</TabsContent>
				<TabsContent value="members" className="mt-4">
					<MembersList clinic={clinic} members={settings.members} />
				</TabsContent>
			</Tabs>
		</section>
	);
}
