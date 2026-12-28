import { useRouter } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { FormField } from "../../../components/form-field.tsx";
import { LimitedInput } from "../../../components/limited-field.tsx";
import { PercentInput, readPercent } from "../../../components/percent-input.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { Input } from "../../../components/ui/input.tsx";
import type { ClinicTheme } from "../../../core/domain/clinic-theme.ts";
import { TEXT_LIMITS } from "../../../core/domain/text.ts";
import { saveClinicSettings } from "../../../server/settings.functions.ts";
import { ThemePicker } from "./-theme-picker.tsx";

export function ClinicForm({
	clinic,
	settings,
}: {
	clinic: string;
	settings: {
		name: string;
		taxRateBps: number;
		followUpAlertDays: number;
		theme: ClinicTheme;
	};
}) {
	const router = useRouter();
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function onSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		const taxRateBps = readPercent(form.get("taxRate"));
		if (taxRateBps === null) {
			setError("Alíquota inválida. Use um número como 6 ou 6,5.");
			return;
		}
		setPending(true);
		setError(null);
		try {
			const result = await saveClinicSettings({
				data: {
					clinicSlug: clinic,
					input: {
						name: String(form.get("name") ?? ""),
						taxRateBps,
						followUpAlertDays: Number(form.get("followUpAlertDays")),
						// Checked by the use case against the offered themes.
						theme: String(form.get("theme") ?? "") as ClinicTheme,
					},
				},
			});
			if (!result.ok) {
				setError(result.message);
				return;
			}
			await router.invalidate();
			toast.success("Configurações salvas.");
		} catch {
			setError("Não foi possível salvar. Tente de novo.");
		} finally {
			setPending(false);
		}
	}

	return (
		<form method="post" className="flex max-w-md flex-col gap-4" onSubmit={onSubmit}>
			<FormField label="Nome da clínica" htmlFor="clinic-name">
				<LimitedInput
					id="clinic-name"
					name="name"
					defaultValue={settings.name}
					limit={TEXT_LIMITS.name}
					required
				/>
			</FormField>
			<FormField
				label="Alíquota de nota fiscal"
				htmlFor="clinic-tax-rate"
				hint="Vale para os próximos atendimentos; os já criados mantêm a alíquota da época."
			>
				<PercentInput
					id="clinic-tax-rate"
					name="taxRate"
					defaultBps={settings.taxRateBps}
					required
				/>
			</FormField>
			<FormField
				label="Antecedência do alerta de retorno (dias)"
				htmlFor="clinic-alert-days"
				hint="Retornos com data dentro desse prazo aparecem como próximos. Vale também para os atendimentos já marcados em “Próximos atendimentos”."
			>
				<Input
					id="clinic-alert-days"
					name="followUpAlertDays"
					type="number"
					inputMode="numeric"
					min={0}
					max={365}
					step={1}
					defaultValue={settings.followUpAlertDays}
					required
				/>
			</FormField>
			<ThemePicker current={settings.theme} />
			{error ? (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			) : null}
			<Button type="submit" disabled={pending} className="self-start">
				{pending ? "Salvando…" : "Salvar"}
			</Button>
		</form>
	);
}
