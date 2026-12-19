import { Input } from "./ui/input.tsx";

/**
 * Narrows a list already on screen by patient or payer name. What is typed
 * stays in the page: it never goes to the address, where names must not be.
 *
 * Example: `<NameFilter value={name} onChange={setName} />`, then
 * `entries.filter((entry) => billedToMatches(entry, name))`.
 */
export function NameFilter({
	value,
	onChange,
}: {
	value: string;
	onChange: (value: string) => void;
}) {
	return (
		<Input
			type="search"
			value={value}
			onChange={(event) => onChange(event.currentTarget.value)}
			placeholder="Filtrar por nome"
			aria-label="Filtrar por paciente ou pagador"
			maxLength={120}
			autoComplete="off"
		/>
	);
}
