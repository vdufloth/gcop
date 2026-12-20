import { CLINIC_THEMES, type ClinicTheme } from "../../../core/domain/clinic-theme.ts";

/**
 * The clinic's theme, as a choice of ready-made looks: one radio per theme,
 * each drawn in its own colours and fonts (`data-theme` on the card applies
 * that theme's variables of styles.css to it). The page itself changes only
 * after "Salvar". Sends `theme` with the form.
 *
 * Example: `<ThemePicker current="lavanda" />` inside the clinic form.
 */
export function ThemePicker({ current }: { current: ClinicTheme }) {
	return (
		<fieldset className="flex flex-col gap-2">
			<legend className="mb-2 text-sm font-medium">Tema</legend>
			<p className="-mt-1 text-xs text-muted-foreground">
				Cores, letras e flores das telas da clínica e da tela de entrada.
			</p>
			<div className="grid grid-cols-2 gap-3">
				{CLINIC_THEMES.map((theme) => (
					<ThemeOption key={theme.id} {...theme} checked={theme.id === current} />
				))}
			</div>
		</fieldset>
	);
}

function ThemeOption({
	id,
	label,
	checked,
}: {
	id: ClinicTheme;
	label: string;
	checked: boolean;
}) {
	return (
		<label
			data-theme={id}
			className="flex cursor-pointer flex-col overflow-hidden rounded-xl border-2 border-border bg-card font-sans text-card-foreground has-checked:border-primary"
		>
			<span aria-hidden="true" className="app-band block h-8" />
			<span className="flex flex-col gap-2 p-3">
				<span className="flex items-center gap-2">
					<input
						type="radio"
						name="theme"
						value={id}
						defaultChecked={checked}
						className="size-4 shrink-0 accent-primary"
					/>
					<span className="font-heading text-base font-semibold">{label}</span>
				</span>
				{/* A sample, not controls: the letters and the colour dots of the theme. */}
				<span aria-hidden="true" className="flex items-center gap-1.5">
					<span className="mr-1 font-heading text-lg leading-none">Aa</span>
					<span className="size-4 rounded-full bg-primary" />
					<span className="size-4 rounded-full border border-input/40 bg-secondary" />
					<span className="size-4 rounded-full border border-input/40 bg-muted" />
				</span>
			</span>
		</label>
	);
}
