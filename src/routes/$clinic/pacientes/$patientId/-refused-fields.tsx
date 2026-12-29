import type { FieldErrors } from "../../../../lib/field-problems.ts";

/**
 * What a long form refused, listed by its save button: whose field each one is,
 * what is wrong with it, and a way there. It gets shorter as they are fixed.
 *
 * Example: `<RefusedFields errors={refusal.fieldErrors.errors} names={fieldNames(blocks)} />`.
 */
export function RefusedFields({
	errors,
	names,
}: {
	errors: FieldErrors;
	/** What to call each field, by its `id`, in the order of the screen. */
	names: Readonly<Record<string, string>>;
}) {
	// A guardian taken out goes with its mistakes.
	const refused = Object.entries(names).filter(([id]) => errors[id] !== undefined);
	if (refused.length === 0) return null;
	return (
		<section
			aria-label="Falta corrigir"
			className="rounded-lg border border-destructive/40 px-4 py-3 text-sm"
		>
			<p className="font-medium">Falta corrigir:</p>
			<ul className="mt-1 flex flex-col gap-1">
				{refused.map(([id, name]) => (
					<li key={id} className="wrap-anywhere">
						<button
							type="button"
							onClick={() => document.getElementById(id)?.focus()}
							className="tap-height block text-left font-medium underline underline-offset-4"
						>
							{name}
						</button>
						<p className="text-destructive">{errors[id]}</p>
					</li>
				))}
			</ul>
		</section>
	);
}
