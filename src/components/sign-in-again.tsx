import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import { coverForGood, coverPage, OVER_COVER, uncoverPage } from "../lib/page-cover.ts";
import {
	declineSignIn,
	dialogReady,
	isSigningIn,
	leaveForLogin,
	resumeSession,
	subscribeToSignIn,
} from "../lib/session-gate.ts";
import { signInWith } from "../lib/sign-in.ts";
import { discardUnsavedInput, hasUnsavedInput } from "../lib/unsaved-input.ts";
import { CredentialFields } from "./credential-fields.tsx";
import { FormDialog, type SubmitOutcome } from "./form-dialog.tsx";
import { confirmDiscard } from "./use-dirty-guard.ts";

/**
 * Asks to sign in again over the screen when the session ended in the middle
 * of a save (`lib/session-gate.ts`), so the form under it stays as it was. The
 * save goes on by itself once `account` signs in.
 *
 * - Another account signing in must not see nor save what was on the screen:
 *   the page is loaded again, through the login page.
 * - Giving up goes to the login page; with something typed, it first asks,
 *   and "Continuar editando" goes back to the form (the text can be copied).
 *
 * Until the account is sure, the screen is hidden (`lib/page-cover.ts`).
 *
 * Render it once in the clinic's layout, outside every form.
 */
export function SignInAgain({ account }: { account: { id: string; email: string } }) {
	const isAsked = useSyncExternalStore(subscribeToSignIn, isSigningIn, () => false);
	const [askingDiscard, setAskingDiscard] = useState(false);
	const [isLeaving, setLeaving] = useState(false);
	const isCovered = isAsked || askingDiscard;
	useEffect(dialogReady, []);
	useLayoutEffect(() => {
		if (!isCovered) return;
		coverPage();
		return uncoverPage;
	}, [isCovered]);

	function leave(how: "assign" | "replace") {
		// Now, not at the next render: the login page may take a while to come.
		coverForGood();
		setLeaving(true);
		discardUnsavedInput();
		leaveForLogin(how);
	}

	async function signIn(form: FormData): Promise<SubmitOutcome> {
		const answer = await signInWith(form);
		if ("refusal" in answer) return { error: answer.refusal };
		if (answer.userId !== account.id) {
			// The requests that wait are never sent: they go away with the page.
			leave("replace");
			return "stay";
		}
		resumeSession();
		return "done";
	}

	function giveUp() {
		if (hasUnsavedInput()) return setAskingDiscard(true);
		leave("assign");
		declineSignIn();
	}

	/** The browser's "back" asks in one go; refused, it still asks who is there. */
	function goBack(): boolean {
		if (hasUnsavedInput() && !confirmDiscard()) return false;
		leave("assign");
		declineSignIn();
		return true;
	}

	function keepEditing() {
		setAskingDiscard(false);
		declineSignIn();
	}

	return (
		<>
			<FormDialog
				open={isAsked && !askingDiscard && !isLeaving}
				onOpenChange={(open) => {
					// Also called once the sign-in went well: nobody is waiting by then.
					if (!open && isSigningIn()) giveUp();
				}}
				title="Sua sessão terminou"
				description="Entre de novo para continuar de onde parou. O que está na tela não se perde."
				submitLabel="Entrar"
				pendingLabel="Entrando…"
				disposable
				onBack={goBack}
				contentProps={OVER_COVER}
				onSubmit={signIn}
			>
				<CredentialFields email={account.email} />
			</FormDialog>
			<FormDialog
				open={askingDiscard && !isLeaving}
				onOpenChange={(open) => {
					if (!open) keepEditing();
				}}
				title="Descartar alterações?"
				description="Sem entrar de novo, o que você digitou não pode ser salvo e será perdido."
				cancelLabel="Continuar editando"
				submitLabel="Descartar"
				pendingLabel="Saindo…"
				destructive
				contentProps={OVER_COVER}
				onSubmit={async () => {
					leave("assign");
					declineSignIn();
					return "stay";
				}}
			>
				{null}
			</FormDialog>
		</>
	);
}
