import { Switch } from "./ui/switch.tsx";

/**
 * Turns a registration on or off in a list: the switch with "Ativo" or
 * "Inativo" beside it (under it on a phone, where the name needs the width), all
 * of it to be tapped. The text is for the eyes only: a screen reader hears the
 * item's name and, from the switch itself, whether it is on.
 *
 * Example: `<ActiveSwitch name={partner.name} active={partner.active}
 * onChange={(active) => toggle(partner.id, active)} />`.
 */
export function ActiveSwitch({
	name,
	active,
	onChange,
}: {
	name: string;
	active: boolean;
	onChange: (active: boolean) => void;
}) {
	return (
		// biome-ignore lint/a11y/noLabelWithoutControl: the switch inside is a button, which a label can hold
		<label className="tap-height inline-flex min-w-11 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 align-middle sm:flex-row sm:gap-2">
			<Switch
				checked={active}
				onCheckedChange={onChange}
				aria-label={`${name}: ativo`}
			/>
			{/* As wide as "Inativo": the switches of a list stay in line. */}
			<span
				aria-hidden="true"
				className="text-center text-xs text-muted-foreground sm:w-12 sm:text-left sm:text-sm"
			>
				{active ? "Ativo" : "Inativo"}
			</span>
		</label>
	);
}
