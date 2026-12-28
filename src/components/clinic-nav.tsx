import {
	ArrowLeftRight,
	CalendarClock,
	ChartColumn,
	CircleMinus,
	CirclePlus,
	FileCheck,
	FileText,
	Home,
	type LucideIcon,
	ReceiptText,
	Settings,
	UserRound,
	Users,
} from "lucide-react";

/*
 * The destinations of a clinic, once, for its two menus: the sidebar of wide
 * screens (`clinic-sidebar.tsx`) and the bottom bar of the others
 * (`clinic-bottom-nav.tsx`).
 */

/**
 * Where the sidebar puts a destination: at the top without a title, under
 * "Dinheiro" or "Análise", in the footer, or in the account menu.
 */
type NavGroup = "daily" | "money" | "analysis" | "footer" | "account";

export interface NavItem {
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
	group: NavGroup;
	/** The icon's own color in the "Mais" sheet, a token; otherwise the label's. */
	iconClass?: string;
	/** Primary items sit on the bottom bar; the others go under "Mais". */
	primary?: boolean;
	/** Only the home link must match the path exactly. */
	exact?: boolean;
	/** Carries the count of overdue follow-ups. */
	overdueBadge?: boolean;
	/** Carries the count of invoices to issue, in grey: work to do, not late. */
	pendingInvoicesCount?: boolean;
}

/** The icon colors of money in and money out (theme tokens, checked for contrast). */
export const MONEY_IN = "text-status-paid-foreground";
export const MONEY_OUT = "text-urgency-overdue";

/**
 * Destinations of a clinic, in menu order. A new screen adds its line here.
 * Keep exactly three primary items: the bottom bar holds them, the "+" and
 * "Mais".
 */
export const NAV: NavItem[] = [
	{
		to: "/$clinic",
		label: "Início",
		icon: Home,
		group: "daily",
		primary: true,
		exact: true,
	},
	{
		to: "/$clinic/atendimentos",
		label: "Atendimentos",
		icon: ReceiptText,
		group: "daily",
		primary: true,
	},
	{
		to: "/$clinic/pacientes",
		label: "Pacientes",
		icon: Users,
		group: "daily",
		primary: true,
	},
	{
		to: "/$clinic/retornos",
		label: "Retornos",
		icon: CalendarClock,
		group: "daily",
		overdueBadge: true,
	},
	{
		to: "/$clinic/recebimentos",
		label: "Recebimentos",
		icon: CirclePlus,
		iconClass: MONEY_IN,
		group: "money",
	},
	{
		to: "/$clinic/despesas",
		label: "Despesas",
		icon: CircleMinus,
		iconClass: MONEY_OUT,
		group: "money",
	},
	{
		to: "/$clinic/notas-fiscais",
		label: "Notas fiscais",
		icon: FileCheck,
		group: "money",
		pendingInvoicesCount: true,
	},
	{
		to: "/$clinic/fluxo-de-caixa",
		label: "Fluxo de caixa",
		icon: ArrowLeftRight,
		group: "money",
	},
	{
		to: "/$clinic/resumo",
		label: "Resumo mensal",
		icon: ChartColumn,
		group: "analysis",
	},
	{
		to: "/$clinic/relatorios/parceiro",
		label: "Relatórios",
		icon: FileText,
		group: "analysis",
	},
	{
		to: "/$clinic/configuracoes",
		label: "Configurações",
		icon: Settings,
		group: "footer",
	},
	// The signed-in user's own account (password), not the clinic's.
	{ to: "/$clinic/conta", label: "Minha conta", icon: UserRound, group: "account" },
];

/** What both menus receive from the clinic layout. */
export interface NavProps {
	clinic: string;
	/** Overdue follow-ups, from the clinic shell (see `OverdueFollowUpsBadge`). */
	overdueFollowUps: number;
	/** Invoices to issue, from the same shell (see `PendingInvoicesCount`). */
	pendingInvoices: number;
}
