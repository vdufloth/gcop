import { Link } from "@tanstack/react-router";
import {
	Building2,
	CalendarClock,
	ChartColumn,
	ChevronDown,
	FileText,
	HandCoins,
	Home,
	LogOut,
	type LucideIcon,
	Menu,
	ReceiptText,
	Settings,
	UserRound,
	Users,
	Wallet,
	X,
} from "lucide-react";
import { useState } from "react";
import { OverdueFollowUpsBadge } from "./follow-up-badge.tsx";
import { InstallAppMenuItem } from "./install-app.tsx";
import { Button } from "./ui/button.tsx";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "./ui/dropdown-menu.tsx";
import {
	Sheet,
	SheetClose,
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
		| "/$clinic/configuracoes"
		| "/$clinic/conta";
	label: string;
	icon: LucideIcon;
	/** Primary items sit on the phone's bottom bar; the others go under "Mais". */
	primary: boolean;
	/** Only the home link must match the path exactly. */
	exact?: boolean;
	/** Carries the count of overdue follow-ups. */
	overdueBadge?: boolean;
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
	{
		to: "/$clinic/retornos",
		label: "Retornos",
		icon: CalendarClock,
		primary: false,
		overdueBadge: true,
	},
	{ to: "/$clinic/resumo", label: "Resumo", icon: ChartColumn, primary: false },
	{
		to: "/$clinic/relatorios/parceiro",
		label: "Relatórios",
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
	// The signed-in user's own account (password), not the clinic's.
	{ to: "/$clinic/conta", label: "Minha conta", icon: UserRound, primary: false },
];

/** How many destinations the wide menu shows in the row; the rest go under "Mais". */
const TOP_ROW_ITEMS = 6;

const barItem =
	"flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 text-[11px] tracking-tight text-muted-foreground data-[status=active]:text-foreground";

const topItem =
	"flex shrink-0 items-center gap-2 border-b-2 border-transparent px-3 py-2 text-sm whitespace-nowrap text-muted-foreground hover:text-foreground data-[status=active]:border-foreground data-[status=active]:text-foreground";

interface NavProps {
	clinic: string;
	/** Overdue follow-ups, from the clinic shell (see `OverdueFollowUpsBadge`). */
	overdueFollowUps: number;
}

/**
 * Wide screens (from `lg`, 1024 px): the six most used destinations in one
 * row under the header and the others in a "Mais" menu, so the row never
 * wraps, with or without the overdue badge. Narrower screens, tablets in
 * portrait included, get the bottom bar.
 */
export function ClinicTopNav({ clinic, overdueFollowUps }: NavProps) {
	return (
		<nav aria-label="Principal" className="hidden border-b px-2 lg:flex print:hidden">
			{NAV.slice(0, TOP_ROW_ITEMS).map((item) => (
				<Link
					key={item.to}
					to={item.to}
					params={{ clinic }}
					activeOptions={{ exact: item.exact ?? false }}
					className={topItem}
				>
					<item.icon aria-hidden="true" className="size-4 shrink-0" />
					{item.label}
					{item.overdueBadge ? (
						<OverdueFollowUpsBadge count={overdueFollowUps} />
					) : null}
				</Link>
			))}
			<MoreMenu clinic={clinic} items={NAV.slice(TOP_ROW_ITEMS)} />
		</nav>
	);
}

/** The destinations that do not fit the wide row. */
function MoreMenu({ clinic, items }: { clinic: string; items: NavItem[] }) {
	return (
		<DropdownMenu>
			<DropdownMenuTrigger className={`${topItem} data-[state=open]:text-foreground`}>
				Mais
				<ChevronDown aria-hidden="true" className="size-4 shrink-0" />
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start">
				{items.map((item) => (
					<DropdownMenuItem key={item.to} asChild>
						<Link
							to={item.to}
							params={{ clinic }}
							className="data-[status=active]:font-semibold"
						>
							<item.icon aria-hidden="true" />
							{item.label}
						</Link>
					</DropdownMenuItem>
				))}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

/** Phones and tablets: bottom bar with the primary destinations and a "Mais" sheet. */
export function ClinicBottomNav({
	clinic,
	overdueFollowUps,
	onSignOut,
}: NavProps & { onSignOut: () => void }) {
	const [moreOpen, setMoreOpen] = useState(false);
	const secondary = NAV.filter((item) => !item.primary);

	return (
		<nav
			aria-label="Principal"
			className="fixed inset-x-0 bottom-0 z-40 flex justify-around border-t bg-background pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] lg:hidden print:hidden"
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
						<OverdueFollowUpsBadge count={overdueFollowUps} />
					</span>
				</SheetTrigger>
				{/* The generated close button says "Close": ours says it in Portuguese. */}
				<SheetContent
					side="bottom"
					className="max-h-[85dvh] overflow-y-auto pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]"
					showCloseButton={false}
				>
					<SheetClose className="absolute top-2 right-2 flex size-10 items-center justify-center rounded-md opacity-70 hover:opacity-100">
						<X aria-hidden="true" className="size-4" />
						<span className="sr-only">Fechar</span>
					</SheetClose>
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
								{item.overdueBadge ? (
									<OverdueFollowUpsBadge count={overdueFollowUps} />
								) : null}
							</Link>
						))}
						<InstallAppMenuItem onOpen={() => setMoreOpen(false)} />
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
