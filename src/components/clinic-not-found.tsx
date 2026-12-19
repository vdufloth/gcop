import { Link } from "@tanstack/react-router";

/**
 * "Not found" shown inside the clinic layout. Set it as `notFoundComponent`
 * of every clinic route whose loader can answer "not found" (a record that
 * does not exist or was deleted), so the header and the navigation stay.
 *
 * Example: `notFoundComponent: () => <ClinicNotFound clinic={clinic} />`.
 */
export function ClinicNotFound({ clinic }: { clinic: string }) {
	return (
		<section>
			<h1 className="text-lg font-semibold">Página não encontrada</h1>
			<p className="mt-1 text-sm text-muted-foreground">
				O endereço não existe ou o registro foi excluído.
			</p>
			<Link to="/$clinic" params={{ clinic }} className="mt-4 inline-block underline">
				Voltar ao início
			</Link>
		</section>
	);
}
