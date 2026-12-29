import { Link, useMatchRoute } from "@tanstack/react-router";
import {
	CircleMinus,
	CirclePlus,
	type LucideIcon,
	Plus,
	ReceiptText,
	Users,
} from "lucide-react";
import { BottomSheet, BottomSheetTrigger } from "./bottom-sheet.tsx";
import { MONEY_IN, MONEY_OUT } from "./clinic-nav.tsx";

interface Entry {
	label: string;
	hint: string;
	icon: LucideIcon;
	iconClass: string;
}

const APPOINTMENT: Entry = {
	label: "Novo atendimento",
	hint: "Paciente, procedimento e valor",
	icon: ReceiptText,
	iconClass: "text-primary",
};

/** What is registered in a dialog of its list, opened by `?new=true`. */
const IN_LISTS: (Entry & {
	to: "/$clinic/recebimentos" | "/$clinic/despesas" | "/$clinic/pacientes";
})[] = [
	{
		to: "/$clinic/recebimentos",
		label: "Recebimento",
		hint: "Dinheiro que entrou",
		icon: CirclePlus,
		iconClass: MONEY_IN,
	},
	{
		to: "/$clinic/despesas",
		label: "Despesa",
		hint: "Conta paga ou a pagar",
		icon: CircleMinus,
		iconClass: MONEY_OUT,
	},
	{
		to: "/$clinic/pacientes",
		label: "Paciente",
		hint: "Cadastro novo",
		icon: Users,
		iconClass: "text-primary",
	},
];

const ENTRY_LINK =
	"flex min-h-16 items-center gap-3.5 rounded-xl px-3 py-1.5 hover:bg-accent";

function EntryText({ label, hint, icon: Icon, iconClass }: Entry) {
	return (
		<>
			<span
				aria-hidden="true"
				className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent"
			>
				<Icon className={`size-5 ${iconClass}`} />
			</span>
			<span className="flex min-w-0 flex-col">
				<span className="font-semibold">{label}</span>
				<span className="text-sm text-muted-foreground">{hint}</span>
			</span>
		</>
	);
}

/**
 * The "+" in the middle of the bottom bar and its sheet, "Registrar": the four
 * things recorded every day. On the list's own screen the form opens over it,
 * with the month and the filters kept.
 */
export function RegisterSheet({ clinic }: { clinic: string }) {
	const matchRoute = useMatchRoute();
	return (
		<BottomSheet
			title="Registrar"
			trigger={
				<BottomSheetTrigger
					aria-label="Registrar"
					className="my-auto flex size-13 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md hover:bg-(--primary-hover) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid"
				>
					<Plus aria-hidden="true" className="size-7" />
				</BottomSheetTrigger>
			}
		>
			{({ leave, close }) => (
				<>
					<Link
						to="/$clinic/atendimentos/novo"
						params={{ clinic }}
						className={ENTRY_LINK}
						onClick={leave}
					>
						<EntryText {...APPOINTMENT} />
					</Link>
					{IN_LISTS.map((entry) => {
						const here = matchRoute({ to: entry.to, params: { clinic } }) !== false;
						return (
							<Link
								key={entry.to}
								to={entry.to}
								params={{ clinic }}
								search={(current) => ({ ...(here ? current : {}), new: true })}
								// Already there: "voltar" should not pass by the same screen twice.
								replace={here}
								resetScroll={!here}
								className={ENTRY_LINK}
								// No new screen to go to: the form gives the focus back to "+".
								onClick={here ? close : leave}
							>
								<EntryText {...entry} />
							</Link>
						);
					})}
				</>
			)}
		</BottomSheet>
	);
}
