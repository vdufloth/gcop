import { createFileRoute, Link } from "@tanstack/react-router";
import {
	CalendarClock,
	ChartColumn,
	CirclePlus,
	HandCoins,
	Plus,
	ReceiptText,
} from "lucide-react";
import { MONEY_IN } from "../../components/clinic-nav.tsx";
import { monthName, shortMonthYear } from "../../components/month-labels.ts";
import { useReceiptDialogs } from "../../components/receipt-dialogs.tsx";
import { Badge } from "../../components/ui/badge.tsx";
import { Button } from "../../components/ui/button.tsx";
import { UpcomingList } from "../../components/upcoming-list.tsx";
import {
	addDays,
	formatDate,
	formatLongDate,
	formatMonth,
	type IsoDate,
	type YearMonth,
	yearOf,
} from "../../core/domain/dates.ts";
import { nothingUpcoming, upcomingTip } from "../../core/domain/home.ts";
import { formatBRL } from "../../core/domain/money.ts";
import { counted } from "../../core/domain/text.ts";
import type { HomeOverview } from "../../core/use-cases/home.ts";
import { clinicHead } from "../../lib/page-title.ts";
import { getHome } from "../../server/home.functions.ts";
import { ChargeList } from "./-charge-list.tsx";
import { type Kpi, KpiCards } from "./-kpi-card.tsx";
import { ALL_LINK, ListCard, NothingHere } from "./-list-card.tsx";
import { type MonthView, useHomeMonth } from "./-use-home-month.ts";

export const Route = createFileRoute("/$clinic/")({
	staticData: { cardsPage: true },
	loader: ({ params }) => getHome({ data: { clinicSlug: params.clinic } }),
	head: ({ match }) => clinicHead("Início", match),
	component: Home,
});

/** The four figures of the clinic, and under them who comes and who owes. */
function Home() {
	const home = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const view = useHomeMonth(clinic, home);
	return (
		<div className="flex flex-col gap-2.5 xl:gap-5">
			<HomeHeader clinic={clinic} today={home.today} />
			<KpiCards
				kpis={kpisOf(clinic, home, view)}
				view={view}
				announce={announcementOf(view)}
			/>
			{home.isNew ? (
				<FirstSteps clinic={clinic} />
			) : (
				<div className="grid gap-2.5 lg:grid-cols-2 xl:gap-4">
					<Upcoming clinic={clinic} home={home} />
					<Charges clinic={clinic} home={home} />
				</div>
			)}
		</div>
	);
}

/**
 * The title with the date and the two shortcuts, beside the sidebar. Below
 * `xl` the bottom bar already says where this is and its "+" has the
 * shortcuts: the title stays for screen readers only.
 */
function HomeHeader({ clinic, today }: { clinic: string; today: IsoDate }) {
	return (
		<header className="flex items-center justify-between gap-3 max-xl:sr-only">
			<div>
				<h1 className="text-2xl leading-tight font-bold">Início</h1>
				<p className="text-muted-foreground">{formatLongDate(today)}</p>
			</div>
			<div className="hidden gap-2.5 xl:flex">
				<Button size="lg" variant="outline" asChild>
					<Link to="/$clinic/recebimentos" params={{ clinic }} search={{ new: true }}>
						<CirclePlus aria-hidden="true" className={MONEY_IN} />
						Registrar recebimento
					</Link>
				</Button>
				<Button size="lg" asChild>
					<Link to="/$clinic/atendimentos/novo" params={{ clinic }}>
						<Plus aria-hidden="true" />
						Novo atendimento
					</Link>
				</Button>
			</div>
		</header>
	);
}

/** "em março", or "dez/26" when it is of another year than the current month. */
function inMonth(month: YearMonth, today: IsoDate): string {
	if (yearOf(month) !== yearOf(today)) return shortMonthYear(month);
	return `em ${monthName(month).toLowerCase()}`;
}

/** What screen readers hear once the figures of another month are on screen. */
function announcementOf({ figures, direction, isWaiting }: MonthView): string {
	if (direction === 0 || isWaiting) return "";
	const { month, netProfitCents, appointmentCount } = figures;
	const appointments = counted(appointmentCount, "atendimento", "atendimentos");
	return `${formatMonth(month)}: lucro líquido ${formatBRL(netProfitCents)}, ${appointments}.`;
}

function kpisOf(
	clinic: string,
	{ today, upcoming, charges }: HomeOverview,
	{ month, figures, monthsBack }: MonthView,
): Kpi[] {
	const { netProfitCents, appointmentCount } = figures;
	// `preload={false}`: a finger that turns the month would load a whole screen each time.
	return [
		{
			tone: "profit",
			icon: ChartColumn,
			figure: formatBRL(netProfitCents),
			negative: netProfitCents < 0,
			ofMonth: true,
			context: inMonth(month, today),
			link: (className) => (
				<Link
					to="/$clinic/resumo/$month"
					params={{ clinic, month }}
					preload={false}
					className={className}
				>
					Lucro líquido
				</Link>
			),
		},
		{
			tone: "appointments",
			icon: ReceiptText,
			figure: String(appointmentCount),
			ofMonth: true,
			context: inMonth(month, today),
			link: (className) => (
				<Link
					to="/$clinic/atendimentos"
					params={{ clinic }}
					search={monthsBack > 0 ? { month } : {}}
					preload={false}
					className={className}
				>
					Atendimentos
				</Link>
			),
		},
		{
			tone: "upcoming",
			icon: CalendarClock,
			figure: String(upcoming.count),
			context: upcomingContext(upcoming, today),
			link: (className) => (
				<Link
					to="/$clinic/atendimentos/proximos"
					params={{ clinic }}
					className={className}
				>
					Próximos<span className="@max-[10rem]:sr-only"> atendimentos</span>
				</Link>
			),
		},
		{
			tone: "charges",
			icon: HandCoins,
			figure: formatBRL(charges.totalCents),
			context: chargesContext(charges),
			link: (className) => (
				<Link
					to="/$clinic/atendimentos/em-aberto"
					params={{ clinic }}
					className={className}
				>
					Cobranças em aberto
				</Link>
			),
		},
	];
}

/** "1 é hoje", or the last day the count covers when nobody comes today. */
function upcomingContext(
	{ todayCount, alertDays }: HomeOverview["upcoming"],
	today: IsoDate,
): string {
	if (todayCount > 0) return counted(todayCount, "é hoje", "são hoje");
	if (alertDays === 0) return "hoje";
	return `até ${formatDate(addDays(today, alertDays)).slice(0, 5)}`;
}

/** How many are late, marked; otherwise how many there are. */
function chargesContext({ overdueCount, count }: HomeOverview["charges"]) {
	if (overdueCount === 0) {
		return count === 0 ? null : counted(count, "cobrança", "cobranças");
	}
	return (
		<Badge
			variant="ghost"
			className="bg-status-overdue px-1.5 text-[length:inherit] font-bold text-status-overdue-foreground @min-[8.5rem]:px-2"
		>
			{counted(overdueCount, "atrasada", "atrasadas")}
		</Badge>
	);
}

function Upcoming({ clinic, home }: { clinic: string; home: HomeOverview }) {
	const { alertDays, visits } = home.upcoming;
	if (visits.length === 0) {
		return (
			<ListCard title="Próximos atendimentos">
				<NothingHere>
					<p>{nothingUpcoming(alertDays)}</p>
					<Link to="/$clinic/retornos" params={{ clinic }} className={ALL_LINK}>
						Ver retornos
					</Link>
				</NothingHere>
			</ListCard>
		);
	}
	return (
		<ListCard
			title="Próximos atendimentos"
			note={upcomingTip(alertDays)}
			all={
				<Link
					to="/$clinic/atendimentos/proximos"
					params={{ clinic }}
					className={ALL_LINK}
				>
					Ver todos
					<span className="sr-only"> os próximos atendimentos</span>
				</Link>
			}
		>
			<UpcomingList clinic={clinic} visits={visits} today={home.today} />
		</ListCard>
	);
}

function Charges({ clinic, home }: { clinic: string; home: HomeOverview }) {
	const { items, count } = home.charges;
	const receipts = useReceiptDialogs(clinic);
	return (
		<>
			<ListCard
				title="Cobranças em aberto"
				all={
					count === 0 ? null : (
						<Link
							to="/$clinic/atendimentos/em-aberto"
							params={{ clinic }}
							className={ALL_LINK}
						>
							{count === 1 ? "Ver todas" : `Ver as ${count}`}
							<span className="sr-only"> as cobranças em aberto</span>
						</Link>
					)
				}
			>
				{count === 0 ? (
					<NothingHere>
						<p>Nenhuma cobrança em aberto.</p>
					</NothingHere>
				) : (
					<ChargeList
						clinic={clinic}
						charges={items}
						today={home.today}
						actions={receipts}
					/>
				)}
			</ListCard>
			{receipts.dialogs}
		</>
	);
}

/** A clinic that has just started: one thing to do instead of two empty lists. */
function FirstSteps({ clinic }: { clinic: string }) {
	return (
		<ListCard title="Comece por aqui">
			<NothingHere>
				<p>Registre o primeiro atendimento e a clínica aparece aqui.</p>
				<div className="mt-3 flex flex-wrap justify-center gap-2.5">
					<Button size="lg" asChild>
						<Link to="/$clinic/atendimentos/novo" params={{ clinic }}>
							<Plus aria-hidden="true" />
							Registrar atendimento
						</Link>
					</Button>
					<Button size="lg" variant="outline" asChild>
						<Link to="/$clinic/configuracoes" params={{ clinic }}>
							Abrir configurações
						</Link>
					</Button>
				</div>
			</NothingHere>
		</ListCard>
	);
}
