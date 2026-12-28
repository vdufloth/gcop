import { type ReactNode, useId } from "react";
import { Card } from "../../components/ui/card.tsx";

/**
 * A list of the home in its white card: the title, a short line under it, the
 * link to the whole list on the right, and the rows.
 *
 * Example: `<ListCard title="Cobranças em aberto" all={<Link …>Ver as 5</Link>}>…</ListCard>`.
 */
export function ListCard({
	title,
	note,
	all,
	children,
}: {
	title: string;
	note?: string;
	/** The link to everything; left out when there is nothing more to see. */
	all?: ReactNode;
	children: ReactNode;
}) {
	const titleId = useId();
	return (
		<Card
			role="region"
			aria-labelledby={titleId}
			className="min-w-0 gap-0 py-1 shadow-none md:pt-2"
		>
			<div className="flex min-h-12 items-center justify-between gap-3 px-4 py-1 xl:px-6">
				<div className="min-w-0">
					<h2 id={titleId} className="text-lg leading-tight font-semibold">
						{title}
					</h2>
					{note ? <p className="text-sm text-muted-foreground">{note}</p> : null}
				</div>
				{all}
			</div>
			{children}
		</Card>
	);
}

/** The look of the link to the whole list: small, but 44 px tall to be tapped. */
export const ALL_LINK =
	"flex min-h-11 shrink-0 items-center text-sm font-bold text-primary underline-offset-4 hover:underline";

/** What a card says in place of the rows it does not have. */
export function NothingHere({ children }: { children: ReactNode }) {
	return (
		<div className="flex flex-1 flex-col items-center justify-center gap-1 px-4 pt-3 pb-6 text-center text-sm text-muted-foreground">
			{children}
		</div>
	);
}
