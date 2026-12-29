import { useRouter } from "@tanstack/react-router";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { failureOf } from "../../../components/form-dialog.tsx";
import { FieldErrorsProvider, FormField } from "../../../components/form-field.tsx";
import { FormInput } from "../../../components/form-input.tsx";
import { FormRefusal } from "../../../components/form-refusal.tsx";
import { LimitedInput } from "../../../components/limited-field.tsx";
import { PercentInput, readPercent } from "../../../components/percent-input.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { useDirtyGuard } from "../../../components/use-dirty-guard.ts";
import { SAVE_FAILED } from "../../../components/use-one-tap.ts";
import { useRefusal } from "../../../components/use-refusal.ts";
import type { ClinicTheme } from "../../../core/domain/clinic-theme.ts";
import { MAX_DUE_DAY, MIN_DUE_DAY } from "../../../core/domain/expense-series.ts";
import type { BasisPoints } from "../../../core/domain/money.ts";
import { TEXT_LIMITS } from "../../../core/domain/text.ts";
import { failureText } from "../../../lib/session-gate.ts";
import { toast } from "../../../lib/toasts.ts";
import { saveClinicSettings } from "../../../server/settings.functions.ts";
import { ThemePicker } from "./-theme-picker.tsx";

export function ClinicForm({
	clinic,
	settings,
	onEditing,
}: {
	clinic: string;
	/** Told when the form starts and stops holding something typed and not saved. */
	onEditing: (editing: boolean) => void;
	settings: {
		name: string;
		taxRateBps: number;
		followUpAlertDays: number;
		theme: ClinicTheme;
		transferDueDay: number;
	};
}) {
	const router = useRouter();
	const formRef = useRef<HTMLFormElement>(null);
	const refusal = useRefusal(formRef, { focusMessage: true });
	const [dirty, setDirty] = useState(false);
	const [pending, setPending] = useState(false);
	/** Where each thing the server may refuse is typed. */
	const FIELD_IDS = {
		name: "clinic-name",
		taxRateBps: "clinic-tax-rate",
		followUpAlertDays: "clinic-alert-days",
		transferDueDay: "clinic-transfer-due-day",
	};

	/** Set synchronously: two taps in the same tick must not save twice. */
	const submitting = useRef(false);
	useDirtyGuard(dirty);
	useEffect(() => {
		onEditing(dirty);
		return () => onEditing(false);
	}, [dirty, onEditing]);

	async function save(form: FormData, taxRateBps: BasisPoints) {
		const result = await saveClinicSettings({
			data: {
				clinicSlug: clinic,
				input: {
					name: String(form.get("name") ?? ""),
					taxRateBps,
					followUpAlertDays: Number(form.get("followUpAlertDays")),
					// Checked by the use case against the offered themes.
					theme: String(form.get("theme") ?? "") as ClinicTheme,
					transferDueDay: Number(form.get("transferDueDay")),
				},
			},
		});
		if (!result.ok) return refusal.refuse(failureOf(result, FIELD_IDS));
		refusal.clear();
		setDirty(false);
		await router.invalidate();
		toast.success("Configurações salvas.");
	}

	async function onSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (submitting.current || refusal.refuseInvalid()) return;
		const form = new FormData(event.currentTarget);
		const taxRateBps = readPercent(form.get("taxRate"));
		// The field says so itself, just above.
		if (taxRateBps === null) return;
		submitting.current = true;
		setPending(true);
		try {
			await save(form, taxRateBps);
		} catch (error) {
			refusal.refuse({ error: failureText(error, SAVE_FAILED) });
		} finally {
			submitting.current = false;
			setPending(false);
		}
	}

	return (
		<form
			ref={formRef}
			method="post"
			noValidate
			className="flex max-w-md flex-col gap-4"
			onSubmit={onSubmit}
			onChange={(event) => {
				setDirty(true);
				refusal.edited(event.target);
			}}
		>
			<FieldErrorsProvider value={refusal.fieldErrors}>
				<FormField label="Nome da clínica" htmlFor="clinic-name">
					<LimitedInput
						id="clinic-name"
						name="name"
						defaultValue={settings.name}
						limit={TEXT_LIMITS.name}
						required
						data-missing="Informe o nome."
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
						invalidText="Alíquota inválida. Use um número como 6 ou 6,5."
						defaultBps={settings.taxRateBps}
						required
					/>
				</FormField>
				<FormField
					label="Antecedência do alerta de retorno (dias)"
					htmlFor="clinic-alert-days"
					hint="Retornos com data dentro desse prazo aparecem como próximos. Vale também para os atendimentos já marcados em “Próximos atendimentos”."
				>
					<FormInput
						id="clinic-alert-days"
						name="followUpAlertDays"
						type="number"
						inputMode="numeric"
						min={0}
						max={365}
						step={1}
						defaultValue={settings.followUpAlertDays}
						required
						data-missing="Informe um número de 0 a 365."
					/>
				</FormField>
				<FormField
					label="Dia do vencimento do repasse"
					htmlFor="clinic-transfer-due-day"
					hint="Dia do mês seguinte em que o repasse vence: o de março vence em abril. Se o mês for mais curto, vale o último dia."
				>
					<FormInput
						id="clinic-transfer-due-day"
						name="transferDueDay"
						type="number"
						inputMode="numeric"
						min={MIN_DUE_DAY}
						max={MAX_DUE_DAY}
						step={1}
						defaultValue={settings.transferDueDay}
						required
						data-missing="Informe um dia de 1 a 31."
					/>
				</FormField>
			</FieldErrorsProvider>
			<ThemePicker current={settings.theme} />
			<FormRefusal refusal={refusal} pending={pending} />
			<Button
				type="submit"
				aria-disabled={pending}
				className="self-start aria-disabled:opacity-50"
			>
				{pending ? "Salvando…" : "Salvar"}
			</Button>
		</form>
	);
}
