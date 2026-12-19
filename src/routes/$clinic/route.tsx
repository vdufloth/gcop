import { createFileRoute, Link, Outlet, useNavigate } from "@tanstack/react-router";
import { Home, LogOut } from "lucide-react";
import { Button } from "../../components/ui/button.tsx";
import { authClient } from "../../lib/auth-client.ts";
import { getClinicShell } from "../../server/clinic.functions.ts";

export const Route = createFileRoute("/$clinic")({
	beforeLoad: async ({ params }) => ({
		shell: await getClinicShell({ data: { clinicSlug: params.clinic } }),
	}),
	component: ClinicLayout,
});

/** Screens are added here as each roadmap phase lands (see docs/ai/roadmap.md). */
const NAV = [{ to: "/$clinic", label: "Início", icon: Home }] as const;

function ClinicLayout() {
	const { shell } = Route.useRouteContext();
	const params = Route.useParams();
	const navigate = useNavigate();

	async function signOut() {
		await authClient.signOut();
		await navigate({ to: "/login" });
	}

	return (
		<div className="flex min-h-dvh flex-col">
			<header className="flex items-center justify-between border-b px-4 py-3">
				<span className="font-semibold">{shell.clinic.name}</span>
				<Button variant="ghost" size="sm" onClick={signOut}>
					<LogOut aria-hidden="true" />
					Sair
				</Button>
			</header>
			<main className="mx-auto w-full max-w-5xl flex-1 p-4 pb-24">
				<Outlet />
			</main>
			<nav
				aria-label="Principal"
				className="fixed inset-x-0 bottom-0 flex justify-around border-t bg-background pb-[env(safe-area-inset-bottom)]"
			>
				{NAV.map((item) => (
					<Link
						key={item.to}
						to={item.to}
						params={params}
						activeOptions={{ exact: true }}
						className="flex min-h-14 min-w-16 flex-col items-center justify-center gap-1 px-3 text-xs text-muted-foreground data-[status=active]:text-foreground"
					>
						<item.icon aria-hidden="true" className="size-5" />
						{item.label}
					</Link>
				))}
			</nav>
		</div>
	);
}
