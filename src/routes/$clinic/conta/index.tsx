import { createFileRoute } from "@tanstack/react-router";
import { InstallAppSection } from "../../../components/install-app.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { Section } from "../../../components/section.tsx";
import { clinicHead } from "../../../lib/page-title.ts";
import { getMyAccount, listMySessions } from "../../../server/account.functions.ts";
import { PasswordForm } from "./-password-form.tsx";
import { OpenSessions } from "./-sessions.tsx";

export const Route = createFileRoute("/$clinic/conta/")({
	loader: async ({ params }) => {
		const data = { clinicSlug: params.clinic };
		const [account, sessions] = await Promise.all([
			getMyAccount({ data }),
			listMySessions({ data }),
		]);
		return { account, sessions };
	},
	head: ({ match }) => clinicHead("Minha conta", match),
	component: MyAccount,
});

const ROLE_LABEL = { owner: "Responsável", admin: "Administrador" } as const;

/**
 * The signed-in user's own account: who they are here, their password and
 * where the account is open; on a device that can install the app, the invitation to do it.
 */
function MyAccount() {
	const { account, sessions } = Route.useLoaderData();
	const { clinic } = Route.useParams();

	return (
		<section className="flex flex-col gap-8">
			<div>
				<PageHeader title="Minha conta" />
				<dl className="grid max-w-md grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
					<dt className="text-muted-foreground">Nome</dt>
					<dd className="min-w-0 break-words">{account.name}</dd>
					<dt className="text-muted-foreground">E-mail</dt>
					<dd className="min-w-0 break-words">{account.email}</dd>
					<dt className="text-muted-foreground">Papel</dt>
					<dd>{ROLE_LABEL[account.role]}</dd>
				</dl>
			</div>
			<Section
				title="Alterar senha"
				note="Ao alterar, as outras sessões desta conta são encerradas. Este aparelho continua conectado."
			>
				<PasswordForm clinic={clinic} email={account.email} />
			</Section>
			<OpenSessions clinic={clinic} sessions={sessions} />
			<InstallAppSection />
		</section>
	);
}
