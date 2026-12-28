import { Link } from "@tanstack/react-router";
import { AccountMenu, AccountMenuText, UserAvatar } from "./account-menu.tsx";
import { ClinicBrand } from "./clinic-brand.tsx";
import { NAV, type NavItem, type NavProps } from "./clinic-nav.tsx";
import { OverdueFollowUpsBadge } from "./follow-up-badge.tsx";
import { PendingInvoicesCount } from "./invoice-count.tsx";
import {
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarGroup,
	SidebarGroupLabel,
	SidebarHeader,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	SidebarTrigger,
	useSidebar,
} from "./ui/sidebar.tsx";

/** The titled groups, in order; "daily" comes first, without a title. */
const TITLED_GROUPS = [
	{ group: "money", title: "Dinheiro" },
	{ group: "analysis", title: "Análise" },
] as const;

function itemsOf(group: NavItem["group"]): NavItem[] {
	return NAV.filter((item) => item.group === group);
}

const LINK_LOOK =
	"h-9 gap-3 pointer-coarse:h-11 px-2.5 text-[0.9375rem] font-medium group-data-[collapsible=icon]:p-[7px]! data-[status=active]:bg-sidebar-accent data-[status=active]:font-bold data-[status=active]:text-sidebar-accent-foreground [&>svg]:size-4.5";

function SidebarLink({
	item,
	clinic,
	overdueFollowUps,
	pendingInvoices,
}: NavProps & { item: NavItem }) {
	const overdue = item.overdueBadge ? overdueFollowUps : 0;
	return (
		<SidebarMenuItem>
			<SidebarMenuButton asChild tooltip={item.label} className={LINK_LOOK}>
				<Link
					to={item.to}
					params={{ clinic }}
					activeOptions={{ exact: item.exact ?? false }}
				>
					<item.icon aria-hidden="true" />
					<span className="min-w-0 flex-1 truncate">{item.label}</span>
					<OverdueFollowUpsBadge count={overdue} />
					{item.pendingInvoicesCount ? (
						<PendingInvoicesCount count={pendingInvoices} />
					) : null}
				</Link>
			</SidebarMenuButton>
			{/* Folded into icons there is no room for the number: a dot stands for it. */}
			{overdue > 0 ? (
				<span
					aria-hidden="true"
					className="pointer-events-none absolute top-0.5 right-0.5 hidden size-2.5 rounded-full border-2 border-sidebar bg-destructive group-data-[collapsible=icon]:block"
				/>
			) : null}
		</SidebarMenuItem>
	);
}

/**
 * Wide screens (from `xl`, 1280 px): every destination in groups, at the left
 * of the screen, with the clinic on top and the account at the foot. It folds
 * into a rail of icons (its button, or Ctrl+B). Smaller screens have the
 * header and the bottom bar instead. Lives inside a `SidebarProvider`.
 */
export function ClinicSidebar({
	clinic,
	overdueFollowUps,
	pendingInvoices,
	brand,
	userName,
	onSignOut,
}: NavProps & {
	brand: { name: string; logoUrl: string | null };
	userName: string;
	onSignOut: () => void;
}) {
	const { isMobile, open } = useSidebar();
	// On a phone the generated component would answer Ctrl+B with a sheet of its own.
	if (isMobile) return null;
	const linksOf = (items: NavItem[]) => (
		<SidebarMenu className="gap-0.5">
			{items.map((item) => (
				<SidebarLink
					key={item.to}
					item={item}
					clinic={clinic}
					overdueFollowUps={overdueFollowUps}
					pendingInvoices={pendingInvoices}
				/>
			))}
		</SidebarMenu>
	);
	return (
		<nav aria-label="Navegação principal" className="hidden xl:block print:hidden">
			<Sidebar
				collapsible="icon"
				// An installed app on a large tablet draws under the status bar.
				className="bg-sidebar pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
			>
				<SidebarHeader className="flex-row items-center justify-between py-3 pl-4 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-2">
					<div className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
						<ClinicBrand clinic={brand} narrow />
					</div>
					<SidebarTrigger
						aria-label={open ? "Recolher menu" : "Expandir menu"}
						aria-expanded={open}
						className="size-8 shrink-0"
					/>
				</SidebarHeader>
				{/* On a short window the rail scrolls too (the generated one would clip it). */}
				<SidebarContent className="gap-1 [scrollbar-width:thin] group-data-[collapsible=icon]:overflow-y-auto group-data-[collapsible=icon]:[scrollbar-width:none]">
					<SidebarGroup className="py-1">{linksOf(itemsOf("daily"))}</SidebarGroup>
					{TITLED_GROUPS.map(({ group, title }) => (
						<SidebarGroup key={group} role="group" aria-label={title} className="py-1">
							<SidebarGroupLabel
								aria-hidden="true"
								// In the rail it is invisible but still there, over the item above.
								className="px-2.5 text-muted-foreground group-data-[collapsible=icon]:pointer-events-none"
							>
								{title}
							</SidebarGroupLabel>
							{linksOf(itemsOf(group))}
						</SidebarGroup>
					))}
				</SidebarContent>
				<SidebarFooter className="gap-1">
					{linksOf(itemsOf("footer"))}
					<AccountMenu
						clinic={clinic}
						userName={userName}
						onSignOut={onSignOut}
						side="top"
					>
						<SidebarMenuButton size="lg" className="px-1.5">
							<UserAvatar name={userName} />
							<AccountMenuText name={userName} />
						</SidebarMenuButton>
					</AccountMenu>
				</SidebarFooter>
			</Sidebar>
		</nav>
	);
}
