import { Input } from "./ui/input.tsx";

/**
 * Narrows a list already on screen by name; `label` says whose. What is typed
 * stays in the page: it never goes to the address, where names must not be.
 *
 * Example: `<NameFilter label="Filtrar por paciente" value={name} onChange={setName} />`,
 * then `appointments.filter((appointment) => nameMatches(appointment.patientName, name))`.
 */
export function NameFilter({
	label,
	value,
	onChange,
}: {
	label: string;
	value: string;
	onChange: (value: string) => void;
}) {
	return (
		<Input
			type="search"
			value={value}
			onChange={(event) => onChange(event.currentTarget.value)}
			placeholder="Filtrar por nome"
			aria-label={label}
			maxLength={120}
			autoComplete="off"
		/>
	);
}
