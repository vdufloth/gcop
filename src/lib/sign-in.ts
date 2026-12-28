import { authClient } from "./auth-client.ts";

const WRONG = "E-mail ou senha incorretos.";
const TOO_MANY = "Muitas tentativas. Aguarde um minuto e tente de novo.";
const UNAVAILABLE = "Não foi possível entrar agora. Tente de novo.";

/** Who signed in, or the message for whoever did not. */
export type SignInAnswer = { userId: string } | { refusal: string };

/**
 * The message for a sign-in the server refused, by its HTTP status. It never
 * says which of the two, e-mail or password, was wrong.
 *
 * Example: `signInRefusal(401)` → `"E-mail ou senha incorretos."`.
 */
export function signInRefusal(status: number): string {
	if (status === 429) return TOO_MANY;
	return status >= 500 ? UNAVAILABLE : WRONG;
}

/**
 * Signs in with the e-mail and password of a form (fields `email` and
 * `password`): the login page and the "sign in again" dialog make this same
 * request, under the same limit of attempts.
 *
 * Example: `const answer = await signInWith(new FormData(form))`.
 */
export async function signInWith(form: FormData): Promise<SignInAnswer> {
	try {
		const result = await authClient.signIn.email({
			email: String(form.get("email") ?? ""),
			password: String(form.get("password") ?? ""),
		});
		if (result.error) return { refusal: signInRefusal(result.error.status) };
		return { userId: result.data.user.id };
	} catch {
		return { refusal: UNAVAILABLE };
	}
}
