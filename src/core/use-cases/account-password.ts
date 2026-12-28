import { z } from "zod";
import "./zod-setup.ts";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "../domain/account.ts";
import type { SessionAccount } from "../ports/index.ts";
import { type ClinicContext, DomainError, SessionEndedError } from "./context.ts";

/** The only thing ever said about a current password that was not accepted. */
const WRONG_CURRENT_PASSWORD = "Senha atual incorreta.";

/** Passwords are taken as typed: never trimmed, never normalized. */
export const changeOwnPasswordInput = z
	.object({
		currentPassword: z
			.string({ error: "Informe a senha atual." })
			.min(1, "Informe a senha atual.")
			// No stored password is longer than this, so it cannot be the right one.
			.max(PASSWORD_MAX_LENGTH, WRONG_CURRENT_PASSWORD),
		newPassword: z
			.string({ error: "Informe a nova senha." })
			.min(
				PASSWORD_MIN_LENGTH,
				`A nova senha deve ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`,
			)
			.max(
				PASSWORD_MAX_LENGTH,
				`A nova senha deve ter no máximo ${PASSWORD_MAX_LENGTH} caracteres.`,
			),
		confirmation: z.string({ error: "Repita a nova senha." }),
	})
	.refine((input) => input.confirmation === input.newPassword, {
		error: "A confirmação não é igual à nova senha.",
		path: ["confirmation"],
	})
	.refine((input) => input.newPassword !== input.currentPassword, {
		error: "A nova senha deve ser diferente da atual.",
		path: ["newPassword"],
	});

export type ChangeOwnPasswordInput = z.input<typeof changeOwnPasswordInput>;

/**
 * The signed-in user replaces their own password. The form is checked first
 * (those mistakes do not count as attempts); then the account registry checks
 * the current password, stores the new one and closes the user's other
 * sessions. Whose password changes comes from the context, never from input.
 * A request whose session ended meanwhile throws `SessionEndedError`.
 *
 * Example: `changeOwnPassword(sessionAccount, context, { currentPassword: "…",
 * newPassword: "…", confirmation: "…" })`.
 */
export async function changeOwnPassword(
	account: SessionAccount,
	context: Pick<ClinicContext, "userId">,
	rawInput: unknown,
): Promise<void> {
	const { currentPassword, newPassword } = changeOwnPasswordInput.parse(rawInput);
	const outcome = await account.changePassword({
		userId: context.userId,
		currentPassword,
		newPassword,
	});
	if (outcome === "signed_out") throw new SessionEndedError();
	if (outcome === "wrong_current_password") {
		throw new DomainError("invalid", WRONG_CURRENT_PASSWORD, "currentPassword");
	}
	if (outcome === "too_many_attempts") {
		throw new DomainError(
			"forbidden",
			"Muitas tentativas. Aguarde um minuto e tente de novo.",
		);
	}
}
