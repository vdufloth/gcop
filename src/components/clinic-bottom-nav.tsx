import { Link, useMatchRoute } from "@tanstack/react-router";
import { type LucideIcon, Menu } from "lucide-react";
import { BottomSheet, BottomSheetTrigger } from "./bottom-sheet.tsx";
import { NAV, type NavItem, type NavProps } from "./clinic-nav.tsx";
import { OverdueFollowUpsBadge } from "./follow-up-badge.tsx";
import { InstallAppMenuItem } from "./install-app.tsx";
import { PendingInvoicesCount } from "./invoice-count.tsx";
import { RegisterSheet } from "./register-sheet.tsx";

/** The same ring as `:focus-visible` in styles.css, for the trigger (Radix marks it with `data-slot`). */
const FOCUS_RING =
	"focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring";

const barItem = `${FOCUS_RING} group/bar relative flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-md px-0.5 text-[11px] tracking-tight text-muted-foreground data-[status=active]:font-semibold data-[status=active]:text-primary`;

/** The icon of a bar item, on a tinted pill while its screen is open. */
function BarIcon({ icon: Icon }: { icon: LucideIcon }) {
	return (
		<span
			aria-hidden="true"
			className="flex rounded-full px-3.5 py-0.5 group-data-[status=active]/bar:bg-accent"
		>
			<Icon className="size-5" />
		</span>
	);
}

function BarLink({ item, clinic }: { item: NavItem; clinic: string }) {
	return (
		<Link
			to={item.to}
			params={{ clinic }}
			activeOptions={{ exact: item.exact ?? false }}
			className={barItem}
		>
			<BarIcon icon={item.icon} />
			{item.label}
		</Link>
	);
}

/**
 * Below `xl` (1280 px), phones and tablets: a bottom bar with the primary
 * destinations, the "+" that registers something (`RegisterSheet`) in the
 * middle, and "Mais". "Sair" is not here: it is in the header's account menu.
 */
export function ClinicBottomNav({
	clinic,
	overdueFollowUps,
	pendingInvoices,
}: NavProps) {
	const primary = NAV.filter((item) => item.primary);
	return (
		<nav
			aria-label="Navegação principal"
			className="app-bottom-bar fixed inset-x-0 bottom-0 z-40 border-t bg-background pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] xl:hidden print:hidden"
		>
			{/* On a tablet the five stay together, within the thumbs' reach. */}
			<div className="mx-auto flex max-w-2xl justify-around">
				{primary.slice(0, 2).map((item) => (
					<BarLink key={item.to} item={item} clinic={clinic} />
				))}
				<div className="flex min-w-0 flex-1 justify-center">
					<RegisterSheet clinic={clinic} />
				</div>
				{primary.slice(2).map((item) => (
					<BarLink key={item.to} item={item} clinic={clinic} />
				))}
				<MoreSheet
					clinic={clinic}
					overdueFollowUps={overdueFollowUps}
					pendingInvoices={pendingInvoices}
				/>
			</div>
		</nav>
	);
}

/** Every destination that is not on the bar, and the invitation to install the app. */
function MoreSheet({ clinic, overdueFollowUps, pendingInvoices }: NavProps) {
	const matchRoute = useMatchRoute();
	const items = NAV.filter((item) => !item.primary);
	// On a screen that is reached from here, "Mais" is where the user is.
	const active = items.some(
		({ to }) => matchRoute({ to, params: { clinic }, fuzzy: true }) !== false,
	);
	return (
		<BottomSheet
			title="Mais"
			description="Outras áreas da clínica."
			trigger={
				<BottomSheetTrigger
					className={barItem}
					{...(active ? { "aria-current": true, "data-status": "active" } : {})}
				>
					<BarIcon icon={Menu} />
					Mais
					{/* Over the icon's corner, so "Mais" lines up with the others. */}
					<span className="absolute top-1 left-1/2 ml-1.5 has-[[data-short]]:-ml-1">
						<OverdueFollowUpsBadge count={overdueFollowUps} short />
					</span>
				</BottomSheetTrigger>
			}
		>
			{({ leave, close }) => (
				<>
					{items.map((item) => (
						<Link
							key={item.to}
							to={item.to}
							params={{ clinic }}
							onClick={leave}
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
							{item.pendingInvoicesCount ? (
								<PendingInvoicesCount count={pendingInvoices} />
							) : null}
						</Link>
					))}
					<InstallAppMenuItem onOpen={close} />
				</>
			)}
		</BottomSheet>
	);
}
