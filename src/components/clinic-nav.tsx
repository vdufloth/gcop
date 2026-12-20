import { Link } from "@tanstack/react-router";
import {
	Building2,
	CalendarClock,
	ChartColumn,
	FileText,
	HandCoins,
	Home,
	LogOut,
	type LucideIcon,
	Menu,
	ReceiptText,
	Settings,
	Users,
	Wallet,
} from "lucide-react";
import { useState } from "react";
import { OverdueFollowUpsBadge } from "./follow-up-badge.tsx";
import { Button } from "./ui/button.tsx";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "./ui/sheet.tsx";

interface NavItem {
	to:
		| "/$clinic"
		| "/$clinic/lancamentos"
		| "/$clinic/recebimentos"
		| "/$clinic/pacientes"
		| "/$clinic/retornos"
		| "/$clinic/contratos"
		| "/$clinic/relatorios/parceiro"
		| "/$clinic/custos-fixos"
		| "/$clinic/resumo"
		| "/$clinic/configuracoes";
	label: string;
	icon: LucideIcon;
	/** Primary items sit on the phone's bottom bar; the others go under "Mais". */
	primary: boolean;
	/** Only the home link must match the path exactly. */
	exact?: boolean;
}

/**
 * Destinations of a clinic, in menu order: the most used first. A new screen
 * adds its line here. Keep at most four primary items: the bottom bar holds
 * them plus "Mais".
 */
const NAV: NavItem[] = [
	{ to: "/$clinic", label: "Início", icon: Home, primary: true, exact: true },
	{
		to: "/$clinic/lancamentos",
		label: "Lançamentos",
		icon: ReceiptText,
		primary: true,
	},
	{
		to: "/$clinic/recebimentos",
		label: "Recebimentos",
		icon: HandCoins,
		primary: true,
	},
	{ to: "/$clinic/pacientes", label: "Pacientes", icon: Users, primary: true },
	{ to: "/$clinic/retornos", label: "Retornos", icon: CalendarClock, primary: false },
	{ to: "/$clinic/resumo", label: "Resumo", icon: ChartColumn, primary: false },
	{
		to: "/$clinic/relatorios/parceiro",
		label: "Relatório do parceiro",
		icon: FileText,
		primary: false,
	},
	{ to: "/$clinic/custos-fixos", label: "Custos fixos", icon: Wallet, primary: false },
	{ to: "/$clinic/contratos", label: "Contratos", icon: Building2, primary: false },
	{
		to: "/$clinic/configuracoes",
		label: "Configurações",
		icon: Settings,
		primary: false,
	},
];

const barItem =
	"flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 text-[11px] tracking-tight text-muted-foreground data-[status=active]:text-foreground";

/**
 * Wide screens: every destination under the header. The ten fit one row from
 * 1280 px with icons and from 1024 px without them (the icons show from `xl`);
 * narrower than that, or with the overdue badge at 1024 px, the row wraps
 * instead of scrolling sideways, so no destination is ever off screen.
 */
export function ClinicTopNav({ clinic }: { clinic: string }) {
	return (
		<nav
			aria-label="Principal"
			className="hidden flex-wrap border-b px-2 md:flex xl:gap-x-1 print:hidden"
		>
			{NAV.map((item) => (
				<Link
					key={item.to}
					to={item.to}
					params={{ clinic }}
					activeOptions={{ exact: item.exact ?? false }}
					className="flex items-center gap-2 border-b-2 border-transparent px-2 py-2 text-sm text-muted-foreground hover:text-foreground data-[status=active]:border-foreground data-[status=active]:text-foreground"
				>
					<item.icon aria-hidden="true" className="hidden size-4 xl:block" />
					{item.label}
					<OverdueFollowUpsBadge clinic={clinic} to={item.to} />
				</Link>
			))}
		</nav>
	);
}

/** Phones: bottom bar with the primary destinations and a "Mais" sheet. */
export function ClinicBottomNav({
	clinic,
	onSignOut,
}: {
	clinic: string;
	onSignOut: () => void;
}) {
	const [moreOpen, setMoreOpen] = useState(false);
	const secondary = NAV.filter((item) => !item.primary);

	return (
		<nav
			aria-label="Principal"
			className="fixed inset-x-0 bottom-0 z-40 flex justify-around border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden print:hidden"
		>
			{NAV.filter((item) => item.primary).map((item) => (
				<Link
					key={item.to}
					to={item.to}
					params={{ clinic }}
					activeOptions={{ exact: item.exact ?? false }}
					className={barItem}
				>
					<item.icon aria-hidden="true" className="size-5" />
					{item.label}
				</Link>
			))}
			<Sheet open={moreOpen} onOpenChange={setMoreOpen}>
				<SheetTrigger className={barItem}>
					<Menu aria-hidden="true" className="size-5" />
					<span className="flex items-center gap-1">
						Mais
						<OverdueFollowUpsBadge clinic={clinic} to="/$clinic/retornos" />
					</span>
				</SheetTrigger>
				<SheetContent side="bottom" className="pb-[env(safe-area-inset-bottom)]">
					<SheetHeader>
						<SheetTitle>Mais</SheetTitle>
						<SheetDescription>Outras áreas da clínica.</SheetDescription>
					</SheetHeader>
					<div className="flex flex-col px-2 pb-4">
						{secondary.map((item) => (
							<Link
								key={item.to}
								to={item.to}
								params={{ clinic }}
								onClick={() => setMoreOpen(false)}
								className="flex min-h-12 items-center gap-3 rounded-md px-3 text-sm hover:bg-accent data-[status=active]:font-semibold"
							>
								<item.icon aria-hidden="true" className="size-5" />
								{item.label}
								<OverdueFollowUpsBadge clinic={clinic} to={item.to} />
							</Link>
						))}
						<Button
							variant="ghost"
							className="min-h-12 justify-start gap-3 px-3"
							onClick={onSignOut}
						>
							<LogOut aria-hidden="true" className="size-5" />
							Sair
						</Button>
					</div>
				</SheetContent>
			</Sheet>
		</nav>
	);
}
