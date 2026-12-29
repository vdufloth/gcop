import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { ConfirmDialog } from "../../../components/confirm-dialog.tsx";
import type { SubmitOutcome } from "../../../components/form-dialog.tsx";
import { Section } from "../../../components/section.tsx";
import { Badge } from "../../../components/ui/badge.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { formatDate } from "../../../core/domain/dates.ts";
import { counted } from "../../../core/domain/text.ts";
import type { SessionView } from "../../../core/use-cases/account-sessions.ts";
import { toast } from "../../../lib/toasts.ts";
import { endMyOtherSessions, endMySession } from "../../../server/account.functions.ts";

const NOTE =
	"Os aparelhos em que esta conta está conectada. Se não reconhecer algum, encerre a sessão dele e altere a senha.";
/** The library notes a use once a day (`updateAge`). */
const DAILY_NOTE = "O último uso é anotado uma vez por dia.";

function startOf({ startedAt }: SessionView): string {
	return `${formatDate(startedAt.date)} às ${startedAt.time}`;
}

/** What is being asked about: one session or all the others. */
type Asked = SessionView | "others";

/**
 * Where the signed-in user's account is open, with the way to end each session
 * but this one, whose way out is "Sair".
 */
export function OpenSessions({
	clinic,
	sessions,
}: {
	clinic: string;
	sessions: SessionView[];
}) {
	const router = useRouter();
	const [open, setOpen] = useState(false);
	/** Outlives the closing, so the question does not change as it fades. */
	const [asked, setAsked] = useState<Asked>("others");
	const others = sessions.filter((session) => !session.isCurrent);

	function ask(about: Asked) {
		setAsked(about);
		setOpen(true);
	}

	async function ended(message: string): Promise<SubmitOutcome> {
		await router.invalidate();
		toast.success(message);
		return "done";
	}

	async function endOne({ id }: SessionView): Promise<SubmitOutcome> {
		const result = await endMySession({ data: { clinicSlug: clinic, input: { id } } });
		return result.ok ? ended("Sessão encerrada.") : { error: result.message };
	}

	async function endOthers(): Promise<SubmitOutcome> {
		const result = await endMyOtherSessions({ data: { clinicSlug: clinic } });
		if (!result.ok) return { error: result.message };
		return ended(
			`${counted(result.value.ended, "sessão encerrada", "sessões encerradas")}.`,
		);
	}

	return (
		<Section
			title="Sessões abertas"
			note={
				// As wide as the list under it.
				<span className="block max-w-2xl">
					{others.length > 0 ? `${NOTE} ${DAILY_NOTE}` : NOTE}
				</span>
			}
		>
			<ul className="max-w-2xl divide-y rounded-lg border">
				{sessions.map((session) => (
					<SessionRow key={session.id} session={session} onEnd={() => ask(session)} />
				))}
			</ul>
			{others.length > 0 ? (
				<Button variant="outline" className="self-start" onClick={() => ask("others")}>
					Encerrar as outras
				</Button>
			) : null}
			<EndDialog
				open={open}
				onOpenChange={setOpen}
				asked={asked}
				othersCount={others.length}
				onEndOne={endOne}
				onEndOthers={endOthers}
			/>
		</Section>
	);
}

function SessionRow({ session, onEnd }: { session: SessionView; onEnd: () => void }) {
	return (
		<li className="flex items-center justify-between gap-2 px-3 py-3 sm:gap-3 sm:px-4">
			<div className="min-w-0 text-sm">
				<p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
					{session.device}
					{session.isCurrent ? <Badge variant="secondary">Este aparelho</Badge> : null}
				</p>
				<p className="text-muted-foreground">
					Entrada: {formatDate(session.startedAt.date)}, {session.startedAt.time}
				</p>
				{session.isCurrent ? null : (
					<p className="text-muted-foreground">
						Último uso: {formatDate(session.lastUsedOn)}
					</p>
				)}
			</div>
			{session.isCurrent ? null : (
				<Button
					variant="outline"
					size="sm"
					onClick={onEnd}
					aria-label={`Encerrar a sessão: ${session.device}, desde ${startOf(session)}`}
				>
					Encerrar
				</Button>
			)}
		</li>
	);
}

/** In the theme's colour, as "Sair": whoever was there can sign in again. */
function EndDialog({
	open,
	onOpenChange,
	asked,
	othersCount,
	onEndOne,
	onEndOthers,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	asked: Asked;
	othersCount: number;
	onEndOne: (session: SessionView) => Promise<SubmitOutcome>;
	onEndOthers: () => Promise<SubmitOutcome>;
}) {
	const one = asked === "others" ? null : asked;
	return (
		<ConfirmDialog
			open={open}
			onOpenChange={onOpenChange}
			title={one ? "Encerrar a sessão?" : "Encerrar as outras sessões?"}
			description={
				one
					? `${one.device}, desde ${startOf(one)}. Para voltar a usar o app nesse aparelho, será preciso entrar de novo.`
					: `${counted(othersCount, "sessão será encerrada", "sessões serão encerradas")}. Este aparelho continua conectado; nos outros, será preciso entrar de novo.`
			}
			confirmLabel="Encerrar"
			pendingLabel="Encerrando…"
			onConfirm={() => (one ? onEndOne(one) : onEndOthers())}
		/>
	);
}
