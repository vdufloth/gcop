import { Link } from "@tanstack/react-router";
import {
	ArrowLeftRight,
	CalendarClock,
	ChartColumn,
	ChevronDown,
	CircleMinus,
	CirclePlus,
	FileCheck,
	FileText,
	Home,
	type LucideIcon,
	Menu,
	ReceiptText,
	Settings,
	UserRound,
	Users,
	X,
} from "lucide-react";
import { useRef, useState } from "react";
import { OverdueFollowUpsBadge } from "./follow-up-badge.tsx";
import { InstallAppMenuItem } from "./install-app.tsx";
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
import { focusScreenTitle } from "./use-screen-focus.ts";

interface NavItem {
	to:
		| "/$clinic"
		| "/$clinic/atendimentos"
		| "/$clinic/recebimentos"
		| "/$clinic/pacientes"
		| "/$clinic/retornos"
		| "/$clinic/relatorios/parceiro"
		| "/$clinic/despesas"
		| "/$clinic/fluxo-de-caixa"
		| "/$clinic/notas-fiscais"
		| "/$clinic/resumo"
		| "/$clinic/configuracoes"
		| "/$clinic/conta";
	label: string;
	icon: LucideIcon;
	/** The icon's own color, a token (money in is green, money out is red); otherwise the label's. */
	iconClass?: string;
	/** Primary items sit on the phone's bottom bar; the others go under "Mais". */
	primary: boolean;
	/** Only the home link must match the path exactly. */
	exact?: boolean;
	/** Carries the count of overdue follow-ups. */
	overdueBadge?: boolean;
}

/** The icon colors of money in and money out (theme tokens, checked for contrast). */
export const MONEY_IN = "text-status-paid-foreground";
export const MONEY_OUT = "text-urgency-overdue";

/**
 * Destinations of a clinic, in menu order: the most used first. A new screen
 * adds its line here. Keep at most four primary items: the bottom bar holds
 * them plus "Mais".
 */
const NAV: NavItem[] = [
	{ to: "/$clinic", label: "Início", icon: Home, primary: true, exact: true },
	{
		to: "/$clinic/atendimentos",
		label: "Atendimentos",
		icon: ReceiptText,
		primary: true,
	},
	{
		to: "/$clinic/recebimentos",
		label: "Recebimentos",
		icon: CirclePlus,
		iconClass: MONEY_IN,
		primary: true,
	},
	{
		to: "/$clinic/despesas",
		label: "Despesas",
		icon: CircleMinus,
		iconClass: MONEY_OUT,
		primary: true,
	},
	{ to: "/$clinic/pacientes", label: "Pacientes", icon: Users, primary: false },
	{
		to: "/$clinic/resumo",
		label: "Resumo mensal",
		icon: ChartColumn,
		primary: false,
	},
	{
		to: "/$clinic/fluxo-de-caixa",
		label: "Fluxo de caixa",
		icon: ArrowLeftRight,
		primary: false,
	},
	{
		to: "/$clinic/notas-fiscais",
		label: "Notas fiscais",
		icon: FileCheck,
		primary: false,
	},
	{
		to: "/$clinic/retornos",
		label: "Retornos",
		icon: CalendarClock,
		primary: false,
		overdueBadge: true,
	},
	{
		to: "/$clinic/relatorios/parceiro",
		label: "Relatórios",
		icon: FileText,
		primary: false,
	},
	{
		to: "/$clinic/configuracoes",
		label: "Configurações",
		icon: Settings,
		primary: false,
	},
	// The signed-in user's own account (password), not the clinic's.
	{ to: "/$clinic/conta", label: "Minha conta", icon: UserRound, primary: false },
];

/**
 * How many destinations the wide menu shows in its row; the rest go under
 * "Mais". From `xl` (1280 px) one more fits than at `lg` (1024 px): the one
 * in between shows in the row only from `xl`, and in "Mais" only below it.
 */
const TOP_ROW_ITEMS = 6;
const TOP_ROW_ITEMS_XL = 7;

/** The same ring as `:focus-visible` in styles.css, for the triggers (Radix marks them with `data-slot`). */
const FOCUS_RING =
	"focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring";

const barItem = `${FOCUS_RING} flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 text-[11px] tracking-tight text-muted-foreground data-[status=active]:text-primary`;

const topItem = `${FOCUS_RING} flex shrink-0 items-center gap-2 border-b-2 border-transparent px-3 py-2 text-sm whitespace-nowrap text-muted-foreground hover:text-foreground data-[status=active]:border-primary data-[status=active]:text-primary`;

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
		<nav
			aria-label="Navegação principal"
			className="hidden border-b bg-card px-2 lg:flex print:hidden"
		>
			{NAV.slice(0, TOP_ROW_ITEMS_XL).map((item, at) => (
				<Link
					key={item.to}
					to={item.to}
					params={{ clinic }}
					activeOptions={{ exact: item.exact ?? false }}
					className={at < TOP_ROW_ITEMS ? topItem : `${topItem} hidden xl:flex`}
				>
					<item.icon
						aria-hidden="true"
						className={`size-4 shrink-0 ${item.iconClass ?? ""}`}
					/>
					{item.label}
					{item.overdueBadge ? (
						<OverdueFollowUpsBadge count={overdueFollowUps} />
					) : null}
				</Link>
			))}
			<MoreMenu
				clinic={clinic}
				items={NAV.slice(TOP_ROW_ITEMS)}
				overdueFollowUps={overdueFollowUps}
			/>
		</nav>
	);
}

/**
 * The destinations that do not fit the wide row. When one of them carries the
 * overdue badge ("Retornos"), so do "Mais" and that entry, as on the phone.
 */
function MoreMenu({
	clinic,
	items,
	overdueFollowUps,
}: {
	clinic: string;
	items: NavItem[];
	overdueFollowUps: number;
}) {
	const badged = items.some((item) => item.overdueBadge);
	/** A destination was chosen: on closing, focus goes to the new screen, not to "Mais". */
	const leaving = useRef(false);
	return (
		<DropdownMenu
			onOpenChange={(open) => {
				if (open) leaving.current = false;
			}}
		>
			<DropdownMenuTrigger className={`${topItem} data-[state=open]:text-foreground`}>
				Mais
				{badged ? <OverdueFollowUpsBadge count={overdueFollowUps} /> : null}
				<ChevronDown aria-hidden="true" className="size-4 shrink-0" />
			</DropdownMenuTrigger>
			<DropdownMenuContent
				align="start"
				onCloseAutoFocus={(event) => {
					if (!leaving.current) return;
					event.preventDefault();
					focusScreenTitle();
				}}
			>
				{items.map((item, at) => (
					<DropdownMenuItem
						key={item.to}
						className={at < TOP_ROW_ITEMS_XL - TOP_ROW_ITEMS ? "xl:hidden" : undefined}
						asChild
						onSelect={() => {
							leaving.current = true;
						}}
					>
						<Link
							to={item.to}
							params={{ clinic }}
							className="data-[status=active]:font-semibold"
						>
							<item.icon aria-hidden="true" className={item.iconClass} />
							{item.label}
							{item.overdueBadge ? (
								<OverdueFollowUpsBadge count={overdueFollowUps} />
							) : null}
						</Link>
					</DropdownMenuItem>
				))}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

/**
 * Phones and tablets: bottom bar with the primary destinations and a "Mais"
 * sheet. "Sair" is not here: it stays in the header, the one place on every
 * layout.
 */
export function ClinicBottomNav({ clinic, overdueFollowUps }: NavProps) {
	const [moreOpen, setMoreOpen] = useState(false);
	/** A destination was chosen: on closing, focus goes to the new screen, not to "Mais". */
	const leaving = useRef(false);
	const secondary = NAV.filter((item) => !item.primary);

	return (
		<nav
			aria-label="Navegação principal"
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
					<item.icon aria-hidden="true" className={`size-5 ${item.iconClass ?? ""}`} />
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
					onOpenAutoFocus={() => {
						leaving.current = false;
					}}
					onCloseAutoFocus={(event) => {
						if (!leaving.current) return;
						event.preventDefault();
						focusScreenTitle();
					}}
				>
					<SheetClose className="absolute top-2 right-2 flex size-10 items-center justify-center rounded-md opacity-70 outline-none hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-[3px] focus-visible:ring-ring/50">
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
								onClick={() => {
									leaving.current = true;
									setMoreOpen(false);
								}}
								className="flex min-h-12 items-center gap-3 rounded-md px-3 text-sm hover:bg-accent data-[status=active]:font-semibold"
							>
								<item.icon
									aria-hidden="true"
									className={`size-5 ${item.iconClass ?? ""}`}
								/>
								{item.label}
								{item.overdueBadge ? (
									<OverdueFollowUpsBadge count={overdueFollowUps} />
								) : null}
							</Link>
						))}
						<InstallAppMenuItem onOpen={() => setMoreOpen(false)} />
					</div>
				</SheetContent>
			</Sheet>
		</nav>
	);
}
