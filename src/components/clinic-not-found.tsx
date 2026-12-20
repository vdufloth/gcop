import { Link, useParams } from "@tanstack/react-router";
import { NOT_FOUND_TITLE } from "../lib/page-title.ts";

/**
 * "Not found" shown inside the clinic layout. Set it as `notFoundComponent`
 * of every clinic route whose loader can answer "not found" (a record that
 * does not exist or was deleted), so the header and the navigation stay. It
 * reads the clinic from the address itself.
 *
 * Example: `notFoundComponent: ClinicNotFound`.
 */
export function ClinicNotFound() {
	const { clinic } = useParams({ strict: false });
	return (
		<section>
			<h1 className="text-lg font-semibold">{NOT_FOUND_TITLE}</h1>
			<p className="mt-1 text-sm text-muted-foreground">
				O endereço não existe ou o registro foi excluído.
			</p>
			{clinic ? (
				<Link to="/$clinic" params={{ clinic }} className="mt-4 inline-block underline">
					Voltar ao início
				</Link>
			) : null}
		</section>
	);
}
