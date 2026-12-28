import { DIALOG_START_ATTRIBUTE } from "../lib/dialog-start.ts";
import { FormField } from "./form-field.tsx";
import { FormInput } from "./form-input.tsx";

/**
 * E-mail and password, in the login page and in the "sign in again" dialog
 * (read by `signInWith`, lib/sign-in.ts). With the e-mail already known, the
 * dialog starts on the password.
 */
export function CredentialFields({ email }: { email?: string }) {
	return (
		<>
			<FormField label="E-mail" htmlFor="email">
				<FormInput
					id="email"
					name="email"
					type="email"
					autoComplete="username"
					defaultValue={email}
					required
					data-missing="Informe o e-mail."
				/>
			</FormField>
			<FormField label="Senha" htmlFor="password">
				<FormInput
					id="password"
					name="password"
					type="password"
					autoComplete="current-password"
					required
					data-missing="Informe a senha."
					{...(email ? { [DIALOG_START_ATTRIBUTE]: "" } : {})}
				/>
			</FormField>
		</>
	);
}
