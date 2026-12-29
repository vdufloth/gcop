import { useRouter } from "@tanstack/react-router";
import { type FormEvent, useRef, useState } from "react";
import { failureOf } from "../../../components/form-dialog.tsx";
import { FieldErrorsProvider, FormField } from "../../../components/form-field.tsx";
import { FormInput } from "../../../components/form-input.tsx";
import { FormRefusal } from "../../../components/form-refusal.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { useUnsavedInput } from "../../../components/use-dirty-guard.ts";
import { useRefusal } from "../../../components/use-refusal.ts";
import { PASSWORD_MIN_LENGTH } from "../../../core/domain/account.ts";
import { failureText } from "../../../lib/session-gate.ts";
import { changeMyPassword } from "../../../server/account.functions.ts";

const FAILED = "Não foi possível alterar a senha. Tente de novo.";

/** Where each thing the server may refuse is typed. */
const FIELD_IDS = {
	currentPassword: "current-password",
	newPassword: "new-password",
	confirmation: "new-password-confirmation",
};

/**
 * Current password, new password and its confirmation. Only a blank field is
 * told here; every other check is made by the server, whose message shows
 * under the field it is about. The fields are emptied once the password changed.
 */
export function PasswordForm({ clinic, email }: { clinic: string; email: string }) {
	const router = useRouter();
	const formRef = useRef<HTMLFormElement>(null);
	const refusal = useRefusal(formRef, { focusMessage: true });
	const [dirty, setDirty] = useState(false);
	const [pending, setPending] = useState(false);
	const [changed, setChanged] = useState(false);
	/** Set synchronously: two taps in the same tick must not send twice. */
	const submitting = useRef(false);
	useUnsavedInput(dirty);

	async function send(form: HTMLFormElement) {
		const fields = new FormData(form);
		const result = await changeMyPassword({
			data: {
				clinicSlug: clinic,
				input: {
					currentPassword: String(fields.get("currentPassword") ?? ""),
					newPassword: String(fields.get("newPassword") ?? ""),
					confirmation: String(fields.get("confirmation") ?? ""),
				},
			},
		});
		if (!result.ok) return refusal.refuse(failureOf(result, FIELD_IDS));
		form.reset();
		refusal.clear();
		setDirty(false);
		setChanged(true);
		// The other sessions ended with the old password: the list under it says so.
		await router.invalidate();
	}

	async function onSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (submitting.current || refusal.refuseInvalid()) return;
		submitting.current = true;
		const form = event.currentTarget;
		setPending(true);
		setChanged(false);
		try {
			await send(form);
		} catch (error) {
			refusal.refuse({ error: failureText(error, FAILED) });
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
			{/* Tells a password manager which account these passwords belong to. */}
			<input
				type="text"
				name="username"
				autoComplete="username"
				value={email}
				readOnly
				hidden
			/>
			<FieldErrorsProvider value={refusal.fieldErrors}>
				<FormField label="Senha atual" htmlFor="current-password">
					<FormInput
						id="current-password"
						name="currentPassword"
						type="password"
						autoComplete="current-password"
						required
						data-missing="Informe a senha atual."
					/>
				</FormField>
				<FormField
					label="Nova senha"
					htmlFor="new-password"
					hint={`Pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`}
				>
					<FormInput
						id="new-password"
						name="newPassword"
						type="password"
						autoComplete="new-password"
						required
						data-missing="Informe a nova senha."
					/>
				</FormField>
				<FormField label="Repita a nova senha" htmlFor="new-password-confirmation">
					<FormInput
						id="new-password-confirmation"
						name="confirmation"
						type="password"
						autoComplete="new-password"
						required
						data-missing="Repita a nova senha."
					/>
				</FormField>
			</FieldErrorsProvider>
			<FormRefusal refusal={refusal} pending={pending} />
			{changed ? (
				<p role="status" className="text-sm font-medium">
					Senha alterada.
				</p>
			) : null}
			<Button
				type="submit"
				aria-disabled={pending}
				className="self-start aria-disabled:opacity-50"
			>
				{pending ? "Alterando…" : "Alterar senha"}
			</Button>
		</form>
	);
}
