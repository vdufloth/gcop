import { Label } from "./ui/label.tsx";
import { Switch } from "./ui/switch.tsx";

/**
 * A yes or no of a form: the switch with its label beside it, both to be tapped.
 *
 * Example: `<SwitchField id="revenue-received" label="Já recebido"
 * checked={received} onChange={setReceived} />`.
 */
export function SwitchField({
	id,
	label,
	checked,
	onChange,
}: {
	id: string;
	label: string;
	checked: boolean;
	onChange: (checked: boolean) => void;
}) {
	return (
		<div className="flex items-center gap-3">
			<Switch id={id} checked={checked} onCheckedChange={onChange} />
			<Label htmlFor={id}>{label}</Label>
		</div>
	);
}
