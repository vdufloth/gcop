import { Link, type LinkProps } from "@tanstack/react-router";
import { Button } from "./ui/button.tsx";
import { useBackTo } from "./use-back-to.ts";

/**
 * "Cancelar" of a form with a page of its own: leaves for the screen the form
 * is about without leaving the form behind, for "back" to open it again. Over
 * the form's entry when that screen is what comes before it, in its place
 * otherwise.
 *
 * Example: `<CancelLink to="/$clinic/pacientes/$patientId" params={params} disabled={pending} />`.
 */
export function CancelLink({
	disabled,
	...link
}: Pick<LinkProps, "to" | "params" | "search"> & { disabled: boolean }) {
	return (
		<Button variant="outline" disabled={disabled} asChild>
			<Link {...link} replace onClick={useBackTo(link)}>
				Cancelar
			</Link>
		</Button>
	);
}
