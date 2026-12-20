import { type FormEvent, useState } from "react";
import { FormField } from "../../../components/form-field.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { Input } from "../../../components/ui/input.tsx";
import { PASSWORD_MIN_LENGTH } from "../../../core/domain/account.ts";
import { changeMyPassword } from "../../../server/account.functions.ts";

type Feedback = { kind: "error" | "changed"; text: string } | null;

const CHANGED: Feedback = { kind: "changed", text: "Senha alterada." };
const FAILED: Feedback = {
	kind: "error",
	text: "Não foi possível alterar a senha. Tente de novo.",
};

/**
 * Current password, new password and its confirmation. Every check is made
 * by the server, which answers the message to show; the fields are emptied
 * once the password changed.
 */
export function PasswordForm({ clinic, email }: { clinic: string; email: string }) {
	const [pending, setPending] = useState(false);
	const [feedback, setFeedback] = useState<Feedback>(null);

	async function send(form: HTMLFormElement): Promise<Feedback> {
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
		if (!result.ok) return { kind: "error", text: result.message };
		form.reset();
		return CHANGED;
	}

	async function onSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const form = event.currentTarget;
		setPending(true);
		setFeedback(null);
		setFeedback(await send(form).catch(() => FAILED));
		setPending(false);
	}

	return (
		<form method="post" className="flex max-w-md flex-col gap-4" onSubmit={onSubmit}>
			{/* Tells a password manager which account these passwords belong to. */}
			<input
				type="text"
				name="username"
				autoComplete="username"
				value={email}
				readOnly
				hidden
			/>
			<FormField label="Senha atual" htmlFor="current-password">
				<Input
					id="current-password"
					name="currentPassword"
					type="password"
					autoComplete="current-password"
					required
				/>
			</FormField>
			<FormField
				label="Nova senha"
				htmlFor="new-password"
				hint={`Pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`}
			>
				<Input
					id="new-password"
					name="newPassword"
					type="password"
					autoComplete="new-password"
					required
				/>
			</FormField>
			<FormField label="Repita a nova senha" htmlFor="new-password-confirmation">
				<Input
					id="new-password-confirmation"
					name="confirmation"
					type="password"
					autoComplete="new-password"
					required
				/>
			</FormField>
			<PasswordFeedback feedback={feedback} />
			<Button type="submit" disabled={pending} className="self-start">
				{pending ? "Alterando…" : "Alterar senha"}
			</Button>
		</form>
	);
}

function PasswordFeedback({ feedback }: { feedback: Feedback }) {
	if (feedback === null) return null;
	if (feedback.kind === "error") {
		return (
			<p role="alert" className="text-sm text-destructive">
				{feedback.text}
			</p>
		);
	}
	return (
		<p role="status" className="text-sm font-medium">
			{feedback.text}
		</p>
	);
}
